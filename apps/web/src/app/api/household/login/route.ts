import { NextRequest, NextResponse } from "next/server";
import { loginDemoHousehold } from "@/lib/demo-api";

function normalizeHouseholdId(value: unknown): string {
  if (typeof value !== "string") return "";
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

  const payload = body as { householdId?: unknown; create?: unknown; name?: unknown };
  const householdId = normalizeHouseholdId(payload.householdId);
  if (!householdId) return NextResponse.json({ error: "householdId is required" }, { status: 400 });
  if (payload.name !== undefined && typeof payload.name !== "string") {
    return NextResponse.json({ error: "name must be a string" }, { status: 400 });
  }

  const existing = loginDemoHousehold(householdId, false);
  if (existing) return NextResponse.json({ household: existing });
  if (payload.create !== true) {
    return NextResponse.json({ error: "Household not found" }, { status: 404 });
  }

  const household = loginDemoHousehold(householdId, true, payload.name);
  if (!household) return NextResponse.json({ error: "Could not create household" }, { status: 500 });
  return NextResponse.json({ household }, { status: 201 });
}
