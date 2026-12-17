import type { APIGatewayProxyHandler } from 'aws-lambda';
import type { DemoConfig } from '../../../shared/types';
import { appendAudit, getAlert, getDemoConfig, putAlert, putDemoConfig } from '../lib/db';
import { getHouseholdId, json } from '../lib/http';
import { dispatchAlertEmail } from '../lib/notify';

export const ackAlert: APIGatewayProxyHandler = async (event) => {
  try {
    const householdId = getHouseholdId(event.headers);
    const alertId = event.pathParameters?.id;
    if (!alertId) return json(400, { error: 'Missing alert id' });

    const alert = await getAlert(householdId, alertId);
    if (!alert) return json(404, { error: 'Alert not found' });

    alert.status = 'ACKNOWLEDGED';
    alert.acknowledgedAt = new Date().toISOString();
    await putAlert(alert);

    await appendAudit(householdId, 'USER', 'ALERT_ACKNOWLEDGED', `Acknowledged "${alert.title}"`);
    return json(200, { alert });
  } catch (err) {
    console.error('ackAlert failed:', err);
    return json(500, { error: 'Failed to acknowledge alert' });
  }
};

export const escalateAlert: APIGatewayProxyHandler = async (event) => {
  try {
    const householdId = getHouseholdId(event.headers);
    const alertId = event.pathParameters?.id;
    if (!alertId) return json(400, { error: 'Missing alert id' });

    const [alert, config] = await Promise.all([
      getAlert(householdId, alertId),
      getDemoConfig(householdId)
    ]);
    if (!alert) return json(404, { error: 'Alert not found' });

    // Backup channel bypasses simulated primary-channel failure
    const backupAttempt = await dispatchAlertEmail(alert, 'BACKUP_EMAIL', false);
    alert.deliveryAttempts.push(backupAttempt);
    alert.status = 'ESCALATED';
    await putAlert(alert);

    await appendAudit(
      householdId,
      'COORDINATOR',
      'ALERT_ESCALATED',
      `Escalated "${alert.title}" via BACKUP_EMAIL (status=${backupAttempt.status}, primaryFailInjected=${config.failDelivery})`
    );
    return json(200, { alert });
  } catch (err) {
    console.error('escalateAlert failed:', err);
    return json(500, { error: 'Failed to escalate alert' });
  }
};

export const updateAdminConfig: APIGatewayProxyHandler = async (event) => {
  try {
    const householdId = getHouseholdId(event.headers);
    const patch = event.body ? (JSON.parse(event.body) as Partial<DemoConfig>) : {};
    const current = await getDemoConfig(householdId);

    const updated: DemoConfig = {
      failLlm: patch.failLlm ?? current.failLlm,
      failDelivery: patch.failDelivery ?? current.failDelivery
    };

    await putDemoConfig(householdId, updated);
    await appendAudit(
      householdId,
      'USER',
      'ADMIN_CONFIG_UPDATED',
      `failLlm=${updated.failLlm}, failDelivery=${updated.failDelivery}`
    );

    return json(200, { config: updated });
  } catch (err) {
    console.error('updateAdminConfig failed:', err);
    return json(500, { error: 'Failed to update admin config' });
  }
};