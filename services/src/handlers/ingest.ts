import type { APIGatewayProxyHandler } from 'aws-lambda';
import badDayRaw from '../scenarios/bad-day.json';
import goodDayRaw from '../scenarios/good-day.json';
import type { ScenarioFile } from '../../../shared/types';
import { runCoordinator } from '../agents/coordinator';
import {
  appendAudit,
  getDemoConfig,
  getHousehold,
  getLatestPlan,
  putAlert,
  putHousehold,
  putPlan,
  putSnapshot
} from '../lib/db';
import { getHouseholdId, json } from '../lib/http';
import { dispatchAlertEmail } from '../lib/notify';

type ScenarioName = 'good-day' | 'bad-day' | 'aqi-spike';

function loadReplayScenario(scenario: ScenarioName, householdId: string): {
  data: ScenarioFile;
  replanReason?: string;
} {
  if (scenario === 'good-day') {
    const base = structuredClone(goodDayRaw as unknown as ScenarioFile);
    base.household.householdId = householdId;
    base.snapshot.householdId = householdId;
    return { data: base };
  }

  const base = structuredClone(badDayRaw as unknown as ScenarioFile);
  base.household.householdId = householdId;
  base.snapshot.householdId = householdId;

  if (scenario === 'aqi-spike') {
    base.snapshot.officialWarnings = ['DENSE_FOG', 'COLD_WAVE'];
    base.snapshot.hourly = base.snapshot.hourly.map((pt) => ({
      ...pt,
      aqi: Math.min(500, pt.aqi + (pt.hour <= 9 ? 50 : 120)),
      tempC: pt.tempC - 2,
      feelsLikeC: pt.feelsLikeC - 2
    }));
    return {
      data: base,
      replanReason: 'AQI forecast spiked above 420 with cold wave warning — outdoor windows cancelled.'
    };
  }

  return { data: base };
}

export const runReplay: APIGatewayProxyHandler = async (event) => {
  try {
    const householdId = getHouseholdId(event.headers);
    const body = event.body ? (JSON.parse(event.body) as { scenario?: ScenarioName }) : {};
    const scenario: ScenarioName = body.scenario ?? 'bad-day';

    if (!['good-day', 'bad-day', 'aqi-spike'].includes(scenario)) {
      return json(400, { error: 'scenario must be good-day, bad-day, or aqi-spike' });
    }

    const { data, replanReason } = loadReplayScenario(scenario, householdId);
    const [config, prevPlan, existingHousehold] = await Promise.all([
      getDemoConfig(householdId),
      getLatestPlan(householdId),
      getHousehold(householdId)
    ]);

    if (existingHousehold) data.household = { ...data.household, ...existingHousehold, householdId };
    data.snapshot.householdId = householdId;
    await Promise.all([putHousehold(data.household), putSnapshot(data.snapshot)]);
    await appendAudit(
      householdId,
      'DATA_PIPELINE',
      'REPLAY_INGESTED',
      `Loaded DEMO scenario "${scenario}" (${data.snapshot.provider}, morning AQI ${data.snapshot.hourly[0]?.aqi})`
    );

    const { plan, assessments, alertsToCreate } = await runCoordinator({
      household: data.household,
      snapshot: data.snapshot,
      previousVersion: prevPlan?.version ?? 0,
      forceFailLlm: config.failLlm,
      replanReason
    });

    await putPlan(plan);
    await appendAudit(
      householdId,
      'SAFETY_ENGINE',
      'FLOORS_EVALUATED',
      assessments.map((a) => `${a.personId}:${a.severityLabel}`).join(', ')
    );

    const savedAlerts = [];
    for (const alert of alertsToCreate) {
      const attempt = await dispatchAlertEmail(alert, 'EMAIL', config.failDelivery);
      alert.deliveryAttempts.push(attempt);
      await putAlert(alert);
      savedAlerts.push(alert);
    }

    await appendAudit(
      householdId,
      'COORDINATOR',
      'PLAN_PUBLISHED',
      `Plan v${plan.version} (safeMode=${plan.safeMode}, alerts=${savedAlerts.length}, conflicts=${plan.conflictsResolved.length})`
    );

    return json(200, { scenario, household: data.household, snapshot: data.snapshot, plan, alerts: savedAlerts });
  } catch (err) {
    console.error('runReplay failed:', err);
    return json(500, { error: 'Failed to run replay scenario' });
  }
};