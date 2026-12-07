import { NextResponse } from "next/server";
import { providerKey } from "../../../../lib/provider-keys";
import { assertMt5Access, getMt5Snapshot } from "../../../../lib/metaapi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertMt5Access(request);
    const key = providerKey(request, "nvidia");
    if (!key) return NextResponse.json({ detail: "Configure NVIDIA_API_KEY in Vercel or enter your NVIDIA key in the existing Settings page." }, { status: 503 });
    const snapshot = await getMt5Snapshot();
    const model = process.env.LIGHTNING_MODEL || "nvidia/nemotron-3.5-lightning-30b-a3b";
    const response = await fetch((process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1") + "/chat/completions", {
      method: "POST",
      headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 1200,
        messages: [
          { role: "system", content: "You are a conservative trading-account risk analyst. Review the supplied live MetaTrader account snapshot and open positions. Explain account condition, concentration, floating P/L, missing stop losses, margin pressure and operational risks. Do not invent market prices or news. Do not issue buy/sell instructions, predict returns, or claim certainty. Explicitly state this is monitoring analysis, not a trade signal." },
          { role: "user", content: JSON.stringify({ account: snapshot.account, positions: snapshot.positions, alerts: snapshot.alerts, timestamp: snapshot.connectedAt }) }
        ]
      })
    });
    const data: any = await response.json().catch(() => ({}));
    if (!response.ok) return NextResponse.json({ detail: data?.error?.message || "NVIDIA analysis failed (HTTP " + response.status + ")." }, { status: 502 });
    return NextResponse.json({ analysis: data?.choices?.[0]?.message?.content || "No analysis text returned.", model, asOf: snapshot.connectedAt, source: "Live MetaTrader 5 account snapshot", disclaimer: "Monitoring and risk analysis only. Not a trading instruction or a guarantee of results." }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = Number((error as any)?.status) || 502;
    return NextResponse.json({ detail: error instanceof Error ? error.message : "MT5 analysis failed." }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
