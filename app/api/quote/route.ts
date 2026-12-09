import { providerKey } from "../../../lib/provider-keys";
import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const key = await providerKey(request, "twelveData");
  if (!key) return NextResponse.json({ detail: "Twelve Data API key is not saved. Open Settings to add it." }, { status: 503 });
  const symbol = request.nextUrl.searchParams.get("symbol") || "";
  if (!/^[A-Z]{3}\/[A-Z]{3}$/.test(symbol)) return NextResponse.json({ detail: "Use a valid Forex symbol such as EUR/USD." }, { status: 400 });
  try {
    const url = new URL("https://api.twelvedata.com/price");
    url.searchParams.set("symbol", symbol);
    const response = await fetch(url, {
      headers: { Authorization: "apikey " + key, Accept: "application/json" },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(15000)
    });
    const payload: any = await response.json();
    if (!response.ok || payload?.status === "error" || payload?.code) {
      const limited = String(payload?.message || "").toLowerCase().includes("credit");
      return NextResponse.json({ detail: payload?.message || "Twelve Data quote request failed.", rate_limited: limited }, { status: limited ? 429 : 502, headers: { "Cache-Control": "no-store" } });
    }
    if (!payload?.price || !Number.isFinite(Number(payload.price))) return NextResponse.json({ detail: "No live price returned for this symbol." }, { status: 404 });
    return NextResponse.json({ symbol, price: Number(payload.price), provider: "Twelve Data", as_of: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ detail: error instanceof Error ? error.message : "Twelve Data quote request failed." }, { status: 502 });
  }
}