import { NextRequest, NextResponse } from "next/server";
import { updateAlert } from "@/lib/demo-api";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string; action: string }> },
) {
  const { id, action } = await context.params;
  if (action !== "ack" && action !== "escalate") {
    return NextResponse.json({ error: "Invalid alert action" }, { status: 400 });
  }

  const alert = updateAlert(id, action);
  if (!alert) {
    return NextResponse.json({ error: "Alert not found" }, { status: 404 });
  }

  return NextResponse.json({ alert });
}
