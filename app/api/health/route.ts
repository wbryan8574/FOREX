import { NextRequest, NextResponse } from "next/server";
import { providerKey } from "../../../lib/provider-keys";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const marketData = Boolean(providerKey(request, "twelveData"));
  const nvidia = Boolean(providerKey(request, "nvidia"));
  return NextResponse.json({
    status: "ok",
    api: "FOREX AI server routes",
    providers: { twelveData: marketData ? "configured" : "missing_key", nvidia: nvidia ? "configured" : "missing_key" },
    models: {
      scanner: process.env.LIGHTNING_MODEL || "nvidia/nemotron-3.5-lightning-30b-a3b",
      reviewer: process.env.SUPER_MODEL || "nvidia/nemotron-3.5-super-vl-120b-a12b"
    },
    calendar: "not_configured",
    checked_at: new Date().toISOString()
  });
}