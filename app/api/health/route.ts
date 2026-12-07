import { NextResponse } from "next/server";
export const runtime = "nodejs";
export async function GET() {
  const marketData = Boolean(process.env.TWELVE_DATA_API_KEY);
  const nvidia = Boolean(process.env.NVIDIA_API_KEY);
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