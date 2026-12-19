import { NextRequest, NextResponse } from "next/server";
import { processCheckIn } from "@/lib/demo-api";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));

  if (!body?.text || typeof body.text !== "string" || !body.text.trim()) {
    return NextResponse.json({ error: "text is required" }, { status: 400 });
  }

  return NextResponse.json(processCheckIn(body));
}
