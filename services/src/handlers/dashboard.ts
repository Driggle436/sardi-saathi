import type { APIGatewayProxyHandler } from 'aws-lambda';
import {
  getDemoConfig,
  getHousehold,
  getLatestPlan,
  getLatestSnapshot,
  listAlerts,
  listAudit
} from '../lib/db';
import { getHouseholdId, json } from '../lib/http';

export const getDashboard: APIGatewayProxyHandler = async (event) => {
  try {
    const householdId = getHouseholdId(event.headers);

    const [household, snapshot, plan, alerts, audit, config] = await Promise.all([
      getHousehold(householdId),
      getLatestSnapshot(householdId),
      getLatestPlan(householdId),
      listAlerts(householdId),
      listAudit(householdId, 50),
      getDemoConfig(householdId)
    ]);

    return json(200, { household, snapshot, plan, alerts, audit, config });
  } catch (err) {
    console.error('getDashboard failed:', err);
    return json(500, { error: 'Failed to load dashboard data' });
  }
};