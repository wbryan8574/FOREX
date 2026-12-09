import { providerKey } from "../../../lib/provider-keys";
import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";

function normaliseUtcTimestamp(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  const raw = value.trim();
  const explicitZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
  const isoLike = raw.includes("T") ? raw : raw.replace(" ", "T");
  const parsed = Date.parse(explicitZone ? isoLike : isoLike + "Z");
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : raw;
}

export async function GET(request: NextRequest) {
  const key = await providerKey(request, "twelveData");
  if (!key) return NextResponse.json({ detail: "Twelve Data API key is not saved. Open Settings to add it." }, { status: 503 });
  const params = request.nextUrl.searchParams;
  const symbol = params.get("symbol") || "";
  const interval = params.get("interval") || "1h";
  const requestedOutputsize = Number(params.get("outputsize") || 250);
  const outputsize = Number.isFinite(requestedOutputsize) ? Math.max(210, Math.min(500, Math.floor(requestedOutputsize))) : 250;
  if (!/^[A-Z]{3}\/[A-Z]{3}$/.test(symbol)) return NextResponse.json({ detail: "Use a valid Forex symbol such as EUR/USD." }, { status: 400 });
  if (!["15min", "1h", "4h", "1day"].includes(interval)) return NextResponse.json({ detail: "Supported intervals: 15min, 1h, 4h, 1day." }, { status: 400 });
  try {
    const url = new URL("https://api.twelvedata.com/time_series");
    url.searchParams.set("symbol", symbol);
    url.searchParams.set("interval", interval);
    url.searchParams.set("outputsize", String(outputsize));
    url.searchParams.set("format", "JSON");
    url.searchParams.set("timezone", "UTC");
    const response = await fetch(url, {
      headers: { Authorization: "apikey " + key, Accept: "application/json" },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(20000)
    });
    const payload: any = await response.json();
    if (!response.ok || payload?.status === "error" || payload?.code) {
      const limited = String(payload?.message || "").toLowerCase().includes("credit");
      return NextResponse.json({ detail: payload?.message || "Twelve Data candle request failed.", rate_limited: limited }, { status: limited ? 429 : 502, headers: { "Cache-Control": "no-store" } });
    }
    const rawValues = Array.isArray(payload?.values) ? payload.values : [];
    if (!rawValues.length) return NextResponse.json({ detail: "No candle data returned for this symbol, interval or subscription." }, { status: 404 });
    const values = rawValues.map((candle: any) => ({ ...candle, datetime: normaliseUtcTimestamp(candle?.datetime) }));
    if (values.some((candle: any) => !candle.datetime)) return NextResponse.json({ detail: "Twelve Data returned a candle without a valid timestamp." }, { status: 502 });
    return NextResponse.json({ symbol, interval, provider: "Twelve Data", timezone: "UTC", meta: payload.meta || {}, values, as_of: values[0].datetime }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ detail: error instanceof Error ? error.message : "Twelve Data request failed." }, { status: 502 });
  }
}