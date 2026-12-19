import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand
} from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'node:crypto';
import type {
  Alert,
  AuditEvent,
  DemoConfig,
  EnvironmentSnapshot,
  Household,
  HouseholdPlan
} from '../../../shared/types';

const TABLE_NAME = process.env.TABLE_NAME!;
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true }
});

const pk = (householdId: string) => `HOUSEHOLD#${householdId}`;
const householdPk = (householdId: string) => `HH#${householdId}`;

export async function getHousehold(householdId: string): Promise<Household | null> {
  const res = await ddb.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { PK: householdPk(householdId), SK: 'PROFILE' } })
  );
  if (res.Item?.data) return res.Item.data as Household;

  const legacy = await ddb.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { PK: pk(householdId), SK: 'PROFILE' } })
  );
  return (legacy.Item?.data as Household) ?? null;
}

export async function putHousehold(household: Household): Promise<void> {
  await ddb.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: { PK: householdPk(household.householdId), SK: 'PROFILE', data: household }
    })
  );
}

export async function getDemoConfig(householdId: string): Promise<DemoConfig> {
  const res = await ddb.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { PK: pk(householdId), SK: 'CONFIG' } })
  );
  return (res.Item?.data as DemoConfig) ?? { failLlm: false, failDelivery: false };
}

export async function putDemoConfig(householdId: string, config: DemoConfig): Promise<void> {
  await ddb.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: { PK: pk(householdId), SK: 'CONFIG', data: config }
    })
  );
}

export async function getLatestSnapshot(householdId: string): Promise<EnvironmentSnapshot | null> {
  const res = await ddb.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { PK: pk(householdId), SK: 'SNAPSHOT#LATEST' } })
  );
  return (res.Item?.data as EnvironmentSnapshot) ?? null;
}

export async function putSnapshot(snapshot: EnvironmentSnapshot): Promise<void> {
  await ddb.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: { PK: pk(snapshot.householdId), SK: 'SNAPSHOT#LATEST', data: snapshot }
    })
  );
}

export async function getLatestPlan(householdId: string): Promise<HouseholdPlan | null> {
  const res = await ddb.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { PK: pk(householdId), SK: 'PLAN#LATEST' } })
  );
  return (res.Item?.data as HouseholdPlan) ?? null;
}

export async function putPlan(plan: HouseholdPlan): Promise<void> {
  await Promise.all([
    ddb.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: { PK: pk(plan.householdId), SK: 'PLAN#LATEST', data: plan }
      })
    ),
    ddb.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: {
          PK: pk(plan.householdId),
          SK: `PLAN#${String(plan.version).padStart(4, '0')}`,
          data: plan
        }
      })
    )
  ]);
}

export async function putAlert(alert: Alert): Promise<void> {
  await ddb.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: { PK: pk(alert.householdId), SK: `ALERT#${alert.alertId}`, data: alert }
    })
  );
}

export async function getAlert(householdId: string, alertId: string): Promise<Alert | null> {
  const res = await ddb.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { PK: pk(householdId), SK: `ALERT#${alertId}` } })
  );
  return (res.Item?.data as Alert) ?? null;
}

export async function listAlerts(householdId: string): Promise<Alert[]> {
  const res = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: { ':pk': pk(householdId), ':prefix': 'ALERT#' }
    })
  );
  const items = (res.Items ?? []).map((i) => i.data as Alert);
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function appendAudit(
  householdId: string,
  actor: AuditEvent['actor'],
  action: string,
  detail: string
): Promise<AuditEvent> {
  const event: AuditEvent = {
    eventId: randomUUID(),
    householdId,
    timestamp: new Date().toISOString(),
    actor,
    action,
    detail
  };
  await ddb.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: {
        PK: pk(householdId),
        SK: `AUDIT#${event.timestamp}#${event.eventId}`,
        data: event
      }
    })
  );
  return event;
}

export async function listAudit(householdId: string, limit = 50): Promise<AuditEvent[]> {
  const res = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: { ':pk': pk(householdId), ':prefix': 'AUDIT#' },
      ScanIndexForward: false,
      Limit: limit
    })
  );
  return (res.Items ?? []).map((i) => i.data as AuditEvent);
}