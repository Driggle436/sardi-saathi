import type { APIGatewayProxyResult } from 'aws-lambda';

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type,x-household-id',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
};

export function json(statusCode: number, body: unknown): APIGatewayProxyResult {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(body)
  };
}

export function getHouseholdId(
  headers: Record<string, string | undefined> | null | undefined
): string {
  if (!headers) return 'demo-sharma-family';
  return headers['x-household-id'] || headers['X-Household-Id'] || 'demo-sharma-family';
}