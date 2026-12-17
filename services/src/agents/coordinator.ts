import { randomUUID } from 'node:crypto';
import type {
  Alert,
  CheckInSignal,
  EnvironmentSnapshot,
  HazardAssessment,
  Household,
  HouseholdPlan
} from '../../../shared/types';
import { callLlmJson } from '../lib/llm';
import {
  enforceSeverityFloor,
  evaluatePersonSafetyFloor,
  getSeverityLabel
} from '../safety/rules';
import { runEnvironmentAgent } from './environment';

const EMERGENCY_LINE = 'If anyone is very unwell, call 112 now.';

export interface CoordinatorOutput {
  plan: HouseholdPlan;
  assessments: HazardAssessment[];
  alertsToCreate: Alert[];
}

function parseBlockedRange(range: string): { startHour: number; endHour: number } | null {
  const m = range.match(/(\d{1,2}):\d{2}\s*-\s*(\d{1,2}):\d{2}/);
  if (!m) return null;
  const startHour = Number(m[1]);
  const endHour = Number(m[2]);
  if (Number.isNaN(startHour) || Number.isNaN(endHour) || endHour <= startHour) return null;
  return { startHour, endHour };
}

function adjustWindowForAvailability(
  window: { startHour: number; endHour: number } | null,
  availability: Household['availability']
): { adjusted: { startHour: number; endHour: number } | null; conflictNote?: string } {
  if (!window || availability.length === 0) return { adjusted: window };

  for (const block of availability) {
    const blocked = parseBlockedRange(block.timeRange);
    if (!blocked) continue;

    const overlaps = window.startHour < blocked.endHour && window.endHour > blocked.startHour;
    if (!overlaps) continue;

    // Prefer moving after the blocked slot if usable time remains
    if (blocked.endHour < window.endHour) {
      return {
        adjusted: { startHour: blocked.endHour, endHour: window.endHour },
        conflictNote:
          `Shifted elder outdoor window from ${window.startHour}:00–${window.endHour}:00 ` +
          `to ${blocked.endHour}:00–${window.endHour}:00 due to "${block.note}" ` +
          `(companion availability needs confirmation).`
      };
    }

    if (blocked.startHour > window.startHour) {
      return {
        adjusted: { startHour: window.startHour, endHour: blocked.startHour },
        conflictNote:
          `Shortened elder outdoor window to ${window.startHour}:00–${blocked.startHour}:00 ` +
          `due to "${block.note}".`
      };
    }

    return {
      adjusted: null,
      conflictNote:
        `Cancelled elder outdoor window (${window.startHour}:00–${window.endHour}:00) ` +
        `due to "${block.note}" — keep indoors unless another companion confirms.`
    };
  }

  return { adjusted: window };
}

export async function runCoordinator(params: {
  household: Household;
  snapshot: EnvironmentSnapshot;
  previousVersion: number;
  forceFailLlm: boolean;
  latestCheckIn?: CheckInSignal;
  replanReason?: string;
}): Promise<CoordinatorOutput> {
  const { household, snapshot, previousVersion, forceFailLlm, latestCheckIn, replanReason } = params;
  const current = snapshot.hourly[0];

  // 1. Delegate environmental scoring & Layer Up inputs to Worker 1
  const envResult = await runEnvironmentAgent(household.members, snapshot, forceFailLlm);

  // 2. Deterministic Safety Engine sets severity floors per person (SR-01)
  const assessments = household.members.map((member) => {
    const checkInForMember =
      latestCheckIn && latestCheckIn.personId === member.personId ? latestCheckIn : undefined;
    return evaluatePersonSafetyFloor(member, snapshot, checkInForMember);
  });

  // 3. Household coordination + conflict resolution (only owner-entered availability)
  const conflictsResolved: string[] = [];
  const memberPlans: HouseholdPlan['memberPlans'] = [];

  for (const member of household.members) {
    const insight = envResult.memberInsights.find((i) => i.personId === member.personId)!;
    const assessment = assessments.find((a) => a.personId === member.personId)!;
    let outdoorWindow = insight.outdoorWindow;

    if (member.role === 'elder') {
      const resolved = adjustWindowForAvailability(outdoorWindow, household.availability);
      outdoorWindow = resolved.adjusted;
      if (resolved.conflictNote) conflictsResolved.push(resolved.conflictNote);
    }

    let verdict: HouseholdPlan['memberPlans'][number]['verdict'] = 'GO';
    const isVulnerable =
      member.role !== 'parent' ||
      member.tags.some((t) => ['asthma', 'bp', 'heart', 'elder', 'child', 'infant'].includes(t));

    if (
      assessment.severityFloor >= 3 ||
      (current && current.aqi >= 401) ||
      (isVulnerable && (!outdoorWindow || (current && current.aqi >= 350 && member.role === 'child')))
    ) {
      verdict = 'STAY_IN';
    } else if (current && current.aqi >= 201 && outdoorWindow && current.hour < outdoorWindow.startHour) {
      verdict = 'DELAY';
    } else if (current && (current.aqi >= 150 || (isVulnerable && current.aqi >= 101))) {
      verdict = 'MASK';
    }

    const indoorAlternative =
      member.role === 'child'
        ? 'Indoor treasure hunt or building-block challenge away from windows.'
        : member.role === 'elder'
          ? 'Gentle seated chair stretches and warm hydration indoors.'
          : 'Keep vigorous workouts indoors until the cleaner air window.';

    memberPlans.push({
      personId: member.personId,
      verdict,
      reason: `${assessment.reason}. ${insight.note}`,
      outdoorWindow,
      indoorAlternative: verdict === 'GO' ? undefined : indoorAlternative,
      layers: insight.layers
    });
  }

  // 4. Optional LLM household summary (never lowers severity or invents facts)
  const fallbackSummary =
    `Morning check (${snapshot.source}, ${snapshot.dataAgeMinutes}m old): ` +
    `AQI ${current?.aqi ?? 'N/A'}, ${current?.tempC ?? 'N/A'}°C. ` +
    (conflictsResolved.length > 0
      ? conflictsResolved[0]
      : envResult.ventilationWindow
        ? `Best room ventilation window: ${envResult.ventilationWindow.startHour}:00–${envResult.ventilationWindow.endHour}:00.`
        : 'Keep windows closed today and monitor air quality.');

  const llm = await callLlmJson<{ summary?: string }>({
    forceFail: forceFailLlm,
    systemPrompt:
      'You are the Household Coordinator Agent for Sardi Saathi. ' +
      'Write a calm, clear 1-to-2 sentence household summary in strict JSON: {"summary": string}. ' +
      'Never diagnose, never give medication advice, never invent neighbours/helpers, and never claim to detect CO.',
    userPrompt: JSON.stringify({
      city: household.city,
      morning: current,
      assessments,
      conflictsResolved,
      ventilationWindow: envResult.ventilationWindow,
      replanReason
    })
  });

  const safeMode = envResult.safeMode || !llm.ok;
  const safeModeReason = !llm.ok
    ? llm.reason
    : envResult.safeModeReason;

  const summary =
    llm.ok && typeof llm.data.summary === 'string' && llm.data.summary.trim().length > 0
      ? llm.data.summary.trim()
      : fallbackSummary;

  const plan: HouseholdPlan = {
    householdId: household.householdId,
    version: previousVersion + 1,
    generatedAt: new Date().toISOString(),
    safeMode,
    safeModeReason,
    source: snapshot.source,
    summary,
    replanReason,
    ventilationWindow: envResult.ventilationWindow,
    memberPlans,
    conflictsResolved
  };

  // 5. Generate Alerts from enforced safety floors (SR-01 & SR-04)
  const alertsToCreate: Alert[] = [];
  const now = new Date().toISOString();

  for (const assessment of assessments) {
    const member = household.members.find((m) => m.personId === assessment.personId)!;
    const finalSeverity = enforceSeverityFloor(assessment.severityFloor, assessment.severityFloor);
    const shouldAlert =
      finalSeverity >= 3 ||
      (finalSeverity >= 2 && member.role !== 'parent') ||
      (latestCheckIn?.personId === member.personId &&
        (latestCheckIn.heaterInClosedRoom || latestCheckIn.missedMeds || latestCheckIn.redFlagTriggered));

    if (!shouldAlert) continue;

    const isCoCritical = assessment.rulesFired.includes('CO_RISK_CRITICAL');
    const isHeaterWarn = assessment.rulesFired.includes('HEATER_CLOSED_ROOM');

    const title = isCoCritical
      ? `CRITICAL CO Risk — ${member.name}`
      : isHeaterWarn
        ? `Closed-Room Heater Warning — ${member.name}`
        : `${getSeverityLabel(finalSeverity)} Alert — ${member.name}`;

    const suggestedAction = isCoCritical
      ? 'Move to fresh air, open doors and windows, turn off the heater only if safe, and consider installing a physical CO alarm.'
      : isHeaterWarn
        ? 'Crack a window for ventilation, do not sleep with a fuel heater burning in a closed room, and use a physical CO alarm.'
        : finalSeverity >= 3
          ? 'Keep indoors, check on them directly, and seek urgent medical help if symptoms worsen.'
          : 'Follow the shifted outdoor window, layer appropriately, and keep medications accessible.';

    alertsToCreate.push({
      alertId: randomUUID(),
      householdId: household.householdId,
      personId: member.personId,
      severity: finalSeverity,
      severityLabel: getSeverityLabel(finalSeverity),
      status: 'OPEN',
      title,
      message: assessment.reason,
      suggestedAction,
      emergencyLine: finalSeverity >= 3 ? EMERGENCY_LINE : undefined,
      createdAt: now,
      deliveryAttempts: [{ channel: 'DASHBOARD', status: 'SENT', at: now }]
    });
  }

  return { plan, assessments, alertsToCreate };
}