import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const provider = body?.provider;
    const key = typeof body?.key === "string" ? body.key.trim() : "";
    if (!["twelveData", "nvidia"].includes(provider) || !key || key.length > 500 || /[\r\n]/.test(key)) {
      return NextResponse.json({ ok: false, detail: "Choose a provider and enter a valid API key." }, { status: 400 });
    }
    if (provider === "twelveData") {
      const url = new URL("https://api.twelvedata.com/forex_pairs");
      url.searchParams.set("format", "JSON");
      const response = await fetch(url, { headers: { Authorization: "apikey " + key }, cache: "no-store" });
      const data: any = await response.json();
      if (!response.ok || data?.status === "error" || data?.code) {
        return NextResponse.json({ ok: false, detail: data?.message || "Twelve Data rejected this key." }, { status: 422 });
      }
      const rows = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : Array.isArray(data?.forex_pairs) ? data.forex_pairs : [];
      return NextResponse.json({ ok: true, provider: "Twelve Data", detail: "API key accepted. " + rows.length + " Forex instruments are available to this account." });
    }
    const response = await fetch((process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1") + "/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ model: process.env.LIGHTNING_MODEL || "nvidia/nemotron-3.5-lightning-30b-a3b", messages: [{ role: "user", content: "Reply with OK." }], max_tokens: 8, temperature: 0 }),
      cache: "no-store"
    });
    const data: any = await response.json();
    if (!response.ok) return NextResponse.json({ ok: false, detail: data?.error?.message || data?.message || "NVIDIA rejected this key (HTTP " + response.status + ")." }, { status: 422 });
    return NextResponse.json({ ok: true, provider: "NVIDIA", detail: "API key accepted. Nemotron endpoint responded successfully." });
  } catch {
    return NextResponse.json({ ok: false, detail: "The provider could not be reached. Check your connection and try again." }, { status: 502 });
  }
}
