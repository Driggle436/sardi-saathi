import { NextRequest, NextResponse } from "next/server";
import { updateConfig } from "@/lib/demo-api";

export async function POST(request: NextRequest) {
  const patch = await request.json().catch(() => ({}));
  return NextResponse.json({ config: updateConfig(patch) });
}
