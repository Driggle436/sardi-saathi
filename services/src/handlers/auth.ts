import type { APIGatewayProxyHandler } from 'aws-lambda';
import type { Household, Member, MemberPreferences } from '../../../shared/types';
import { getHousehold, putHousehold } from '../lib/db';
import { getHouseholdId, json } from '../lib/http';

const DEFAULT_PREFERENCES: MemberPreferences = {
  language: 'english',
  sensitivity: 'normal',
  clothingStyle: 'casual'
};

const isOneOf = <T extends string>(value: unknown, options: readonly T[]): value is T =>
  typeof value === 'string' && options.includes(value as T);

function normalizeHouseholdId(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '');
}

function parseBody(body: string | null): Record<string, unknown> | null {
  if (!body) return {};
  try {
    const parsed: unknown = JSON.parse(body);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function isPreferencesPatch(value: Record<string, unknown>): value is Partial<MemberPreferences> {
  const allowedKeys = ['language', 'sensitivity', 'clothingStyle'];
  return (
    Object.keys(value).length > 0 &&
    Object.keys(value).every((key) => allowedKeys.includes(key)) &&
    (value.language === undefined || isOneOf(value.language, ['english', 'hindi', 'hinglish'])) &&
    (value.sensitivity === undefined || isOneOf(value.sensitivity, ['normal', 'high'])) &&
    (value.clothingStyle === undefined || isOneOf(value.clothingStyle, ['casual', 'formal', 'active']))
  );
}

function createHousehold(householdId: string, name: string | undefined): Household {
  const parentName = name?.trim() || 'Family member';
  const member = (
    personId: string,
    memberName: string,
    role: Member['role'],
    age: number,
    tags: Member['tags'],
    preferredLanguage: Member['preferredLanguage']
  ): Member => ({
    personId,
    name: memberName,
    role,
    age,
    tags,
    preferredLanguage,
    preferences: { ...DEFAULT_PREFERENCES }
  });

  return {
    householdId,
    city: 'Delhi',
    members: [
      member(`${householdId}-parent`, parentName, 'parent', 35, [], 'en'),
      member(`${householdId}-child`, 'Child', 'child', 8, ['child'], 'en'),
      member(`${householdId}-elder`, 'Elder', 'elder', 70, ['elder'], 'hi')
    ],
    contacts: { parentEmail: '', backupEmail: '' },
    availability: []
  };
}

export const loginHousehold: APIGatewayProxyHandler = async (event) => {
  try {
    const body = parseBody(event.body);
    if (!body) return json(400, { error: 'Request body must be a JSON object' });

    const householdId = normalizeHouseholdId(body.householdId);
    if (!householdId) return json(400, { error: 'householdId is required' });

    const household = await getHousehold(householdId);
    if (household) return json(200, { household });

    if (body.create !== true) return json(404, { error: 'Household not found' });

    if (body.name !== undefined && typeof body.name !== 'string') {
      return json(400, { error: 'name must be a string' });
    }

    const created = createHousehold(householdId, body.name);
    await putHousehold(created);
    return json(201, { household: created });
  } catch (err) {
    console.error('loginHousehold failed:', err);
    return json(500, { error: 'Failed to log in to household' });
  }
};

export const updatePreferences: APIGatewayProxyHandler = async (event) => {
  try {
    const householdId = normalizeHouseholdId(getHouseholdId(event.headers));
    const body = parseBody(event.body);
    if (!body) return json(400, { error: 'Request body must be a JSON object' });

    if (typeof body.personId !== 'string' || !body.personId.trim()) {
      return json(400, { error: 'personId is required' });
    }

    if (!body.preferences || typeof body.preferences !== 'object' || Array.isArray(body.preferences)) {
      return json(400, { error: 'preferences must be an object' });
    }

    const preferences = body.preferences as Record<string, unknown>;
    if (!isPreferencesPatch(preferences)) return json(400, { error: 'preferences contains invalid settings' });

    const household = await getHousehold(householdId);
    if (!household) return json(404, { error: 'Household not found' });

    const memberIndex = household.members.findIndex((member) => member.personId === body.personId);
    if (memberIndex === -1) return json(404, { error: 'Member not found' });

    const member: Member = {
      ...household.members[memberIndex],
      preferences: {
        ...DEFAULT_PREFERENCES,
        ...household.members[memberIndex].preferences,
        ...preferences
      }
    };
    household.members[memberIndex] = member;
    await putHousehold(household);

    return json(200, { member, household });
  } catch (err) {
    console.error('updatePreferences failed:', err);
    return json(500, { error: 'Failed to update member preferences' });
  }
};
