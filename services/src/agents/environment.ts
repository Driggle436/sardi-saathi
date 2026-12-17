import type {
  EnvironmentSnapshot,
  HourlyPoint,
  LayerPlan,
  PersonProfile,
  StyleMode
} from '../../../shared/types';
import { callLlmJson } from '../lib/llm';

export interface MemberEnvironmentInsight {
  personId: string;
  outdoorWindow: { startHour: number; endHour: number } | null;
  layers: Record<StyleMode, LayerPlan>;
  note: string;
}

export interface EnvironmentAgentOutput {
  ventilationWindow: { startHour: number; endHour: number } | null;
  memberInsights: MemberEnvironmentInsight[];
  safeMode: boolean;
  safeModeReason?: string;
}

function isAqiVulnerable(person: PersonProfile): boolean {
  return (
    person.age <= 12 ||
    person.age >= 65 ||
    person.tags.some((t) => ['child', 'infant', 'elder', 'asthma', 'bp', 'heart'].includes(t))
  );
}

function isColdVulnerable(person: PersonProfile): boolean {
  return (
    person.age <= 5 ||
    person.age >= 65 ||
    person.tags.some((t) => ['infant', 'elder', 'bp', 'heart'].includes(t))
  );
}

function findBestWindow(
  points: HourlyPoint[],
  qualifies: (p: HourlyPoint) => boolean,
  score: (p: HourlyPoint) => number,
  maxHours = 4
): { startHour: number; endHour: number } | null {
  const runs: HourlyPoint[][] = [];
  let currentRun: HourlyPoint[] = [];

  for (const pt of points) {
    if (qualifies(pt)) {
      if (currentRun.length > 0 && pt.hour !== currentRun[currentRun.length - 1].hour + 1) {
        runs.push(currentRun);
        currentRun = [];
      }
      currentRun.push(pt);
    } else if (currentRun.length > 0) {
      runs.push(currentRun);
      currentRun = [];
    }
  }
  if (currentRun.length > 0) runs.push(currentRun);
  if (runs.length === 0) return null;

  let bestSlice: HourlyPoint[] = [];
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const run of runs) {
    const winLen = Math.min(run.length, maxHours);
    for (let i = 0; i <= run.length - winLen; i++) {
      const slice = run.slice(i, i + winLen);
      const avg = slice.reduce((acc, p) => acc + score(p), 0) / slice.length;
      if (avg > bestScore) {
        bestScore = avg;
        bestSlice = slice;
      }
    }
  }

  return bestSlice.length > 0
    ? { startHour: bestSlice[0].hour, endHour: bestSlice[bestSlice.length - 1].hour + 1 }
    : null;
}

function buildLayerPlan(
  person: PersonProfile,
  hourly: HourlyPoint[],
  style: StyleMode
): LayerPlan {
  const temps = hourly.map((h) => h.feelsLikeC);
  const minFeels = temps.length > 0 ? Math.min(...temps) : 15;
  const maxFeels = temps.length > 0 ? Math.max(...temps) : 18;
  const maxAqi = hourly.length > 0 ? Math.max(...hourly.map((h) => h.aqi)) : 80;
  const extraWarmth = isColdVulnerable(person);
  const isChild = person.role === 'child' || person.tags.includes('child');

  const styleOutfits: Record<StyleMode, { base: string; mid: string; outer: string }> = {
    casual: {
      base: extraWarmth || minFeels < 10 ? 'Thermal inner top' : 'Full-sleeve cotton tee',
      mid: isChild ? 'Zip-up fleece pullover (easy off)' : 'Knit sweater or fleece',
      outer: minFeels <= 8 || extraWarmth ? 'Insulated puffer jacket' : 'Light windcheater jacket'
    },
    formal: {
      base: extraWarmth || minFeels < 10 ? 'Thermal undershirt + dress shirt' : 'Cotton dress shirt',
      mid: 'Fine-knit V-neck or blazer',
      outer: minFeels <= 8 || extraWarmth ? 'Wool overcoat' : 'Light trench / structured coat'
    },
    active: {
      base: 'Moisture-wicking thermal base',
      mid: isChild ? 'Half-zip breathable hoodie' : 'Light fleece half-zip',
      outer: minFeels <= 8 ? 'Windproof shell jacket' : 'Light breathable track jacket'
    }
  };

  const accessories: string[] = [];
  if (maxAqi >= 200) {
    accessories.push(isChild ? 'Child-sized N95/KF94 mask' : 'N95 mask');
  }
  if (minFeels <= 8 || extraWarmth) {
    accessories.push('Woollen cap & scarf');
  }
  if (extraWarmth && minFeels <= 10) {
    accessories.push('Warm socks & gloves');
  }
  if (maxAqi >= 250 && isAqiVulnerable(person)) {
    accessories.push('Keep rescue inhaler/meds handy');
  }

  const peelCandidate = hourly.find((h) => h.feelsLikeC >= (extraWarmth ? 19 : 16));
  const peelOffHour = peelCandidate ? peelCandidate.hour : maxFeels >= 18 ? 13 : 14;

  const byHour = hourly.map((h) => {
    const activeLayers: ('base' | 'mid' | 'outer')[] = ['base'];
    const midThreshold = extraWarmth ? 20 : 18;
    const outerThreshold = extraWarmth ? 14 : 11;
    if (h.feelsLikeC < midThreshold) activeLayers.push('mid');
    if (h.feelsLikeC < outerThreshold) activeLayers.push('outer');
    return { hour: h.hour, activeLayers };
  });

  return {
    personId: person.personId,
    ...styleOutfits[style],
    accessories,
    peelOffHour,
    byHour
  };
}

export async function runEnvironmentAgent(
  members: PersonProfile[],
  snapshot: EnvironmentSnapshot,
  forceFailLlm: boolean
): Promise<EnvironmentAgentOutput> {
  const hourly = snapshot.hourly;

  // Ventilation window: cleanest outdoor hour(s) (AQI <= 210, visibility >= 1000m)
  const ventilationWindow = findBestWindow(
    hourly,
    (p) => p.aqi <= 210 && p.visibilityM >= 1000,
    (p) => -p.aqi + p.tempC * 2,
    2
  );

  const baseInsights: MemberEnvironmentInsight[] = members.map((person) => {
    const vulnAqi = isAqiVulnerable(person);
    const vulnCold = isColdVulnerable(person);

    const aqiLimit = vulnAqi ? 235 : 310;
    const feelsMin = vulnCold ? 12 : 8;
    const visMin = vulnCold ? 800 : 300;

    const outdoorWindow = findBestWindow(
      hourly,
      (p) => p.aqi <= aqiLimit && p.feelsLikeC >= feelsMin && p.visibilityM >= visMin,
      (p) => -p.aqi + p.feelsLikeC * 4,
      4
    );

    const layers: Record<StyleMode, LayerPlan> = {
      casual: buildLayerPlan(person, hourly, 'casual'),
      formal: buildLayerPlan(person, hourly, 'formal'),
      active: buildLayerPlan(person, hourly, 'active')
    };

    const note = outdoorWindow
      ? `Best stretch is ${outdoorWindow.startHour}:00–${outdoorWindow.endHour}:00.`
      : 'Outdoor conditions stay unfavorable across the day.';

    return { personId: person.personId, outdoorWindow, layers, note };
  });

  // Optional LLM refinement for crisp one-line reasoning
  const llm = await callLlmJson<{ notes?: Record<string, string> }>({
    forceFail: forceFailLlm,
    systemPrompt:
      'You are the Environment & Risk Worker Agent for Sardi Saathi. ' +
      'Given weather/AQI windows and family profiles, return strict JSON: {"notes": {"<personId>": "<one concise factual line>"}}. ' +
      'Never diagnose illnesses or recommend medication changes.',
    userPrompt: JSON.stringify({
      source: snapshot.provider,
      dataAgeMinutes: snapshot.dataAgeMinutes,
      warnings: snapshot.officialWarnings,
      morning: hourly[0],
      members: members.map((m) => ({ id: m.personId, age: m.age, tags: m.tags })),
      windows: baseInsights.map((b) => ({ personId: b.personId, outdoorWindow: b.outdoorWindow }))
    })
  });

  if (llm.ok && llm.data.notes) {
    for (const insight of baseInsights) {
      const customNote = llm.data.notes[insight.personId];
      if (typeof customNote === 'string' && customNote.trim().length > 0) {
        insight.note = customNote.trim();
      }
    }
    return { ventilationWindow, memberInsights: baseInsights, safeMode: false };
  }

  return {
    ventilationWindow,
    memberInsights: baseInsights,
    safeMode: true,
    safeModeReason: llm.ok ? undefined : llm.reason
  };
}