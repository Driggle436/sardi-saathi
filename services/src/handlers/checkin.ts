import type { APIGatewayProxyHandler } from 'aws-lambda';
import type { Language } from '../../../shared/types';
import { runCareAgent } from '../agents/care';
import { runCoordinator } from '../agents/coordinator';
import {
  appendAudit,
  getDemoConfig,
  getHousehold,
  getLatestPlan,
  getLatestSnapshot,
  putAlert,
  putPlan
} from '../lib/db';
import { getHouseholdId, json } from '../lib/http';
import { dispatchAlertEmail } from '../lib/notify';

export const handleCheckIn: APIGatewayProxyHandler = async (event) => {
  try {
    const householdId = getHouseholdId(event.headers);
    const body = event.body
      ? (JSON.parse(event.body) as { personId?: string; text?: string; language?: Language })
      : {};

    if (!body.text || body.text.trim().length === 0) {
      return json(400, { error: 'text is required' });
    }

    const [household, snapshot, prevPlan, config] = await Promise.all([
      getHousehold(householdId),
      getLatestSnapshot(householdId),
      getLatestPlan(householdId),
      getDemoConfig(householdId)
    ]);

    if (!household || !snapshot) {
      return json(400, { error: 'No active household or weather snapshot — run /replay first.' });
    }

    const person =
      household.members.find((m) => m.personId === body.personId) ??
      household.members.find((m) => m.role === 'elder') ??
      household.members[0];

    const language: Language = body.language ?? person.preferredLanguage;

    const careResult = await runCareAgent({
      householdId,
      person,
      rawText: body.text.trim(),
      language,
      currentAqi: snapshot.hourly[0]?.aqi ?? 0,
      forceFailLlm: config.failLlm
    });

    await appendAudit(
      householdId,
      'CARE_AGENT',
      'CHECKIN_PROCESSED',
      `${person.name}: symptoms=[${careResult.signal.symptoms.join(',')}] heater=${careResult.signal.heaterInClosedRoom} negated=${careResult.signal.negated}`
    );

    const { plan, alertsToCreate } = await runCoordinator({
      household,
      snapshot,
      previousVersion: prevPlan?.version ?? 0,
      forceFailLlm: config.failLlm,
      latestCheckIn: careResult.signal,
      replanReason: `Updated after check-in reply from ${person.name}.`
    });

    await putPlan(plan);

    const savedAlerts = [];
    for (const alert of alertsToCreate.filter((a) => a.personId === person.personId)) {
      const attempt = await dispatchAlertEmail(alert, 'EMAIL', config.failDelivery);
      alert.deliveryAttempts.push(attempt);
      await putAlert(alert);
      savedAlerts.push(alert);
    }

    await appendAudit(
      householdId,
      'COORDINATOR',
      'REPLAN_AFTER_CHECKIN',
      `Plan v${plan.version}, ${savedAlerts.length} alert(s) issued.`
    );

    return json(200, { signal: careResult.signal, plan, alerts: savedAlerts });
  } catch (err) {
    console.error('handleCheckIn failed:', err);
    return json(500, { error: 'Failed to process check-in' });
  }
};