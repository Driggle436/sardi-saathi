import { NextRequest, NextResponse } from "next/server";
import type { MemberPreferences } from "@shared/types";
import { updateDemoPreferences } from "@/lib/demo-api";

const isOneOf = <T extends string>(value: unknown, options: readonly T[]): value is T =>
  typeof value === "string" && options.includes(value as T);

function isPreferencesPatch(value: Record<string, unknown>): value is Partial<MemberPreferences> {
  const allowedKeys = ["language", "sensitivity", "clothingStyle"];
  return (
    Object.keys(value).length > 0 &&
    Object.keys(value).every((key) => allowedKeys.includes(key)) &&
    (value.language === undefined || isOneOf(value.language, ["english", "hindi", "hinglish"])) &&
    (value.sensitivity === undefined || isOneOf(value.sensitivity, ["normal", "high"])) &&
    (value.clothingStyle === undefined || isOneOf(value.clothingStyle, ["casual", "formal", "active"]))
  );
}

function normalizeHouseholdId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Request body must be a JSON object" }, { status: 400 });
  }

  const payload = body as { personId?: unknown; preferences?: unknown };
  if (typeof payload.personId !== "string" || !payload.personId.trim()) {
    return NextResponse.json({ error: "personId is required" }, { status: 400 });
  }
  if (!payload.preferences || typeof payload.preferences !== "object" || Array.isArray(payload.preferences)) {
    return NextResponse.json({ error: "preferences must be an object" }, { status: 400 });
  }

  const values = payload.preferences as Record<string, unknown>;
  if (!isPreferencesPatch(values)) {
    return NextResponse.json({ error: "preferences contains invalid settings" }, { status: 400 });
  }

  const householdId = normalizeHouseholdId(
    request.headers.get("x-household-id") || process.env.NEXT_PUBLIC_HOUSEHOLD_ID || "demo-sharma-family",
  );
  const result = updateDemoPreferences(
    householdId,
    payload.personId,
    values,
  );
  if (!result) return NextResponse.json({ error: "Household or member not found" }, { status: 404 });
  return NextResponse.json(result);
}
