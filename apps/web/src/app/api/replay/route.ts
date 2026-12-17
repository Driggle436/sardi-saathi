import { NextRequest, NextResponse } from "next/server";
import { replayScenario } from "@/lib/demo-api";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  const scenario = body?.scenario;

  if (!["good-day", "bad-day", "aqi-spike"].includes(scenario)) {
    return NextResponse.json({ error: "scenario must be good-day, bad-day, or aqi-spike" }, { status: 400 });
  }

  return NextResponse.json(replayScenario(scenario));
}
