import { NextResponse } from "next/server";
import { getDashboard } from "@/lib/demo-api";

export async function GET() {
  return NextResponse.json(getDashboard());
}
