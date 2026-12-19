import badDayRaw from "@/data/bad-day.json";
import goodDayRaw from "@/data/good-day.json";
import type {
  Alert,
  AuditEvent,
  CheckInSignal,
  DashboardResponse,
  DemoConfig,
  Household,
  HouseholdPlan,
  Language,
  Member,
  MemberPreferences,
  ScenarioFile,
  Severity,
  SeverityLabel,
} from "@shared/types";

export type ScenarioName = "good-day" | "bad-day" | "aqi-spike";

interface DemoState {
  household: ScenarioFile["household"] | null;
  snapshot: ScenarioFile["snapshot"] | null;
  plan: HouseholdPlan | null;
  alerts: Alert[];
  audit: AuditEvent[];
  config: DemoConfig;
  planVersion: number;
}

const globalStore = globalThis as typeof globalThis & {
  __sardiDemoState?: DemoState;
  __sardiDemoHouseholds?: Map<string, Household>;
};

const state: DemoState =
  globalStore.__sardiDemoState ?? {
    household: null,
    snapshot: null,
    plan: null,
    alerts: [],
    audit: [],
    config: { failLlm: false, failDelivery: false },
    planVersion: 0,
  };
globalStore.__sardiDemoState = state;
const households = globalStore.__sardiDemoHouseholds ?? new Map<string, Household>();
globalStore.__sardiDemoHouseholds = households;

const DEFAULT_PREFERENCES: MemberPreferences = {
  language: "english",
  sensitivity: "normal",
  clothingStyle: "casual",
};

function clone<T>(value: T): T {
  return structuredClone(value);
}

function addAudit(actor: AuditEvent["actor"], action: string, detail: string) {
  state.audit.unshift({
    eventId: crypto.randomUUID(),
    householdId: state.household?.householdId ?? "demo-sharma-family",
    timestamp: new Date().toISOString(),
    actor,
    action,
    detail,
  });
  state.audit = state.audit.slice(0, 50);
}

function severityLabel(severity: Severity): SeverityLabel {
  return (["NORMAL", "INFO", "WARNING", "URGENT", "CRITICAL"] as SeverityLabel[])[severity];
}

function makePlan(scenario: ScenarioName, replanReason?: string): HouseholdPlan {
  if (!state.household || !state.snapshot) {
    throw new Error("No active household or weather snapshot");
  }

  const current = state.snapshot.hourly[0];
  const bad = scenario !== "good-day";
  state.planVersion += 1;

  const memberPlans: HouseholdPlan["memberPlans"] = state.household.members.map((member) => {
    const vulnerable = member.tags.length > 0;
    const verdict = bad
      ? vulnerable
        ? "STAY_IN"
        : "MASK"
      : "GO";

    const outdoorWindow = bad
      ? vulnerable
        ? null
        : { startHour: 13, endHour: 15 }
      : { startHour: 10, endHour: 16 };

    return {
      personId: member.personId,
      verdict,
      reason: bad
        ? (current.aqi >= 300
            ? "Severe winter pollution and low temperatures require extra caution."
            : "A high-risk weather period is present.")
        : "Conditions are suitable for normal outdoor activity with routine winter layers.",
      outdoorWindow,
      indoorAlternative: verdict === "GO" ? undefined : "Stay warm indoors, keep windows closed, and monitor symptoms.",
      layers: {
        casual: {
          personId: member.personId,
          base: "Moisture-wicking thermal top",
          mid: "Warm sweater",
          outer: vulnerable ? "Insulated windproof jacket" : "Light jacket",
          accessories: ["Cap", "Woollen scarf", "Warm socks"],
          peelOffHour: bad ? 15 : 14,
          byHour: [],
        },
        formal: {
          personId: member.personId,
          base: "Thin thermal shirt",
          mid: "Collared wool layer",
          outer: "Coat",
          accessories: ["Scarf", "Gloves"],
          peelOffHour: 15,
          byHour: [],
        },
        active: {
          personId: member.personId,
          base: "Performance thermal",
          mid: "Light fleece",
          outer: vulnerable ? "Breathing mask and windproof shell" : "Windbreaker",
          accessories: ["Cap", "Warm socks"],
          peelOffHour: 14,
          byHour: [],
        },
      },
    };
  });

  const conflictsResolved = bad && state.household.availability.length
    ? [`Shifted or cancelled the elder outdoor window due to "${state.household.availability[0].note}".`]
    : [];

  return {
    householdId: state.household.householdId,
    version: state.planVersion,
    generatedAt: new Date().toISOString(),
    safeMode: scenario === "aqi-spike",
    safeModeReason: scenario === "aqi-spike" ? "AQI spike detected; advisory mode has been activated." : undefined,
    source: state.snapshot.source,
    summary: scenario === "good-day"
      ? `Conditions are more favorable in ${state.household.city}: AQI ${current.aqi}, ${current.tempC}°C. Normal family routines can continue with a warm layer.`
      : `Winter risk is elevated in ${state.household.city}: AQI ${current.aqi}, ${current.tempC}°C. Keep vulnerable family members indoors and use the cleanest available hours.`,
    replanReason,
    ventilationWindow: bad ? null : { startHour: 12, endHour: 16 },
    memberPlans,
    conflictsResolved,
  };
}

export function getDashboard(householdId?: string): DashboardResponse | null {
  if (householdId && state.household?.householdId !== householdId && !loginDemoHousehold(householdId)) {
    return null;
  }

  return {
    household: state.household,
    snapshot: state.snapshot,
    plan: state.plan,
    alerts: state.alerts,
    audit: state.audit,
    config: state.config,
  };
}

export function loginDemoHousehold(householdId: string, create = false, name?: string): Household | null {
  let household = households.get(householdId);
  if (!household && householdId === "demo-sharma-family") {
    household = clone((goodDayRaw as unknown as ScenarioFile).household);
    household.householdId = householdId;
    household.members = household.members.map((member) => ({
      ...member,
      preferences: {
        ...DEFAULT_PREFERENCES,
        language:
          member.preferredLanguage === "hi"
            ? "hindi"
            : member.preferredLanguage === "hinglish"
              ? "hinglish"
              : "english",
      },
    }));
  } else if (!household && create) {
    const makeMember = (
      personId: string,
      memberName: string,
      role: Member["role"],
      age: number,
      tags: Member["tags"],
      preferredLanguage: Member["preferredLanguage"],
    ): Member => ({
      personId,
      name: memberName,
      role,
      age,
      tags,
      preferredLanguage,
      preferences: { ...DEFAULT_PREFERENCES },
    });
    household = {
      householdId,
      city: "Delhi",
      members: [
        makeMember(`${householdId}-parent`, name?.trim() || "Family member", "parent", 35, [], "en"),
        makeMember(`${householdId}-child`, "Child", "child", 8, ["child"], "en"),
        makeMember(`${householdId}-elder`, "Elder", "elder", 70, ["elder"], "hi"),
      ],
      contacts: { parentEmail: "", backupEmail: "" },
      availability: [],
    };
  }

  if (!household) return null;

  households.set(householdId, household);
  if (state.household?.householdId === householdId) return household;

  state.household = household;
  state.snapshot = clone((goodDayRaw as unknown as ScenarioFile).snapshot);
  state.snapshot.householdId = householdId;
  state.alerts = [];
  state.audit = [];
  state.plan = makePlan("good-day");
  return household;
}

export function updateDemoPreferences(
  householdId: string,
  personId: string,
  preferences: Partial<MemberPreferences>,
) {
  const household = households.get(householdId);
  if (!household) return null;
  const member = household.members.find((item) => item.personId === personId);
  if (!member) return null;

  member.preferences = { ...DEFAULT_PREFERENCES, ...member.preferences, ...preferences };
  households.set(householdId, household);
  if (state.household?.householdId === householdId) state.household = household;
  return { member, household };
}

export function replayScenario(scenario: ScenarioName) {
  const base = clone((scenario === "good-day" ? goodDayRaw : badDayRaw) as unknown as ScenarioFile);
  const householdId = state.household?.householdId ?? "demo-sharma-family";
  const savedHousehold = households.get(householdId);
  if (savedHousehold) base.household = clone(savedHousehold);
  base.household.householdId = householdId;
  base.snapshot.householdId = householdId;

  if (scenario === "aqi-spike") {
    base.snapshot.officialWarnings = ["DENSE_FOG", "COLD_WAVE"];
    base.snapshot.hourly = base.snapshot.hourly.map((point) => ({
      ...point,
      aqi: Math.min(500, point.aqi + (point.hour <= 9 ? 50 : 120)),
      tempC: point.tempC - 2,
      feelsLikeC: point.feelsLikeC - 2,
    }));
  }

  state.household = base.household;
  households.set(householdId, base.household);
  state.snapshot = base.snapshot;
  state.alerts = [];
  state.plan = makePlan(
    scenario,
    scenario === "aqi-spike"
      ? "AQI forecast spiked above 420 with cold wave warning — outdoor windows cancelled."
      : undefined,
  );

  if (scenario !== "good-day") {
    const current = base.snapshot.hourly[0];
    const severity: Severity = scenario === "aqi-spike" ? 4 : current.aqi >= 350 ? 3 : 2;
    const member = base.household.members.find((item) => item.role === "elder") ?? base.household.members[0];
    const now = new Date().toISOString();
    state.alerts.push({
      alertId: crypto.randomUUID(),
      householdId: base.household.householdId,
      personId: member.personId,
      severity,
      severityLabel: severityLabel(severity),
      status: "OPEN",
      title: severity >= 4 ? `Critical Weather Alert — ${member.name}` : `Urgent Health Alert — ${member.name}`,
      message: `Air quality is ${current.aqi} and the feels-like temperature is ${current.feelsLikeC}°C.`,
      suggestedAction: "Keep vulnerable family members indoors, use a mask for essential travel, and monitor symptoms.",
      emergencyLine: severity >= 4 ? "If anyone is very unwell, call 112 now." : undefined,
      createdAt: now,
      deliveryAttempts: [{ channel: "DASHBOARD", status: "SENT", at: now }],
    });
  }

  addAudit("DATA_PIPELINE", "REPLAY_INGESTED", `Loaded DEMO scenario "${scenario}" (${base.snapshot.provider})`);
  addAudit("COORDINATOR", "PLAN_PUBLISHED", `Plan v${state.plan.version} published`);

  return {
    scenario,
    household: state.household,
    snapshot: state.snapshot,
    plan: state.plan,
    alerts: state.alerts,
  };
}

export function processCheckIn(body: { personId?: string; text: string; language?: Language }) {
  if (!state.household || !state.snapshot) {
    throw new Error("No active household or weather snapshot — run replay first.");
  }

  const person =
    state.household.members.find((member) => member.personId === body.personId) ??
    state.household.members.find((member) => member.role === "elder") ??
    state.household.members[0];

  const text = body.text.toLowerCase();
  const negated = /not |no |nahin|nahi/.test(text);
  const heaterInClosedRoom = /heater|heating|heater chal/.test(text);
  const missedMeds = /miss|forgot|dawa|medic/.test(text);
  const redFlag = /breath|chest|unconscious|blue|severe|baarish/.test(text);
  const symptoms = [
    /headache|sar dard|sir dard/.test(text) ? "headache" : null,
    /fever|bukhar/.test(text) ? "fever" : null,
    /cough|khansi/.test(text) ? "cough" : null,
    /breath|saans/.test(text) ? "breathing difficulty" : null,
  ].filter((item): item is string => item !== null);

  const signal: CheckInSignal = {
    checkInId: crypto.randomUUID(),
    householdId: state.household.householdId,
    personId: person.personId,
    timestamp: new Date().toISOString(),
    rawText: body.text,
    language: body.language ?? person.preferredLanguage,
    symptoms,
    heaterInClosedRoom,
    missedMeds,
    negated,
    ambiguous: symptoms.length === 0 && !heaterInClosedRoom && !missedMeds,
    redFlagTriggered: redFlag,
    clarifyingQuestion: redFlag
      ? "Is breathing back to normal? If symptoms are severe or worsening, seek emergency help."
      : heaterInClosedRoom
        ? "Is there fresh-air ventilation and a working carbon monoxide alarm?"
        : undefined,
    parentSummary: `Reported: ${symptoms.length ? symptoms.join(", ") : "no clear symptoms"}. ${heaterInClosedRoom ? "A heater is in use in a closed room. " : ""}${missedMeds ? "Medication may have been missed." : ""}${redFlag ? " A red-flag symptom was mentioned." : ""}`.trim(),
  };

  state.plan = makePlan("bad-day", `Updated after check-in reply from ${person.name}.`);
  addAudit("CARE_AGENT", "CHECKIN_PROCESSED", `${person.name}: symptoms=[${symptoms.join(",")}] heater=${heaterInClosedRoom}`);

  const alerts: Alert[] = [];
  if (heaterInClosedRoom || missedMeds || redFlag) {
    const severity: Severity = redFlag ? 4 : 3;
    const now = new Date().toISOString();
    alerts.push({
      alertId: crypto.randomUUID(),
      householdId: state.household.householdId,
      personId: person.personId,
      severity,
      severityLabel: severityLabel(severity),
      status: "OPEN",
      title: redFlag ? `CRITICAL Symptom Alert — ${person.name}` : `Health Safety Alert — ${person.name}`,
      message: signal.parentSummary,
      suggestedAction: redFlag
        ? "If symptoms are severe or worsening, stop activity and seek emergency medical help."
        : "Open a window safely for ventilation and confirm whether medication was missed.",
      emergencyLine: redFlag ? "If anyone is very unwell, call 112 now." : undefined,
      createdAt: now,
      deliveryAttempts: [{ channel: "DASHBOARD", status: "SENT", at: now }],
    });
    state.alerts = [...alerts, ...state.alerts];
  }

  addAudit("COORDINATOR", "REPLAN_AFTER_CHECKIN", `Plan v${state.plan.version}, ${alerts.length} alert(s) issued`);
  return { signal, plan: state.plan, alerts };
}

export function updateAlert(id: string, action: "ack" | "escalate") {
  const alert = state.alerts.find((item) => item.alertId === id);
  if (!alert) return null;

  if (action === "ack") {
    alert.status = "ACKNOWLEDGED";
    alert.acknowledgedAt = new Date().toISOString();
  } else {
    const now = new Date().toISOString();
    alert.status = "ESCALATED";
    alert.deliveryAttempts.push({ channel: "BACKUP_EMAIL", status: "SENT", at: now });
  }

  addAudit("USER", action === "ack" ? "ALERT_ACKNOWLEDGED" : "ALERT_ESCALATED", `Updated "${alert.title}"`);
  return alert;
}

export function updateConfig(patch: Partial<DemoConfig>) {
  state.config = {
    failLlm: patch.failLlm ?? state.config.failLlm,
    failDelivery: patch.failDelivery ?? state.config.failDelivery,
  };
  addAudit("USER", "ADMIN_CONFIG_UPDATED", `failLlm=${state.config.failLlm}, failDelivery=${state.config.failDelivery}`);
  return state.config;
}
