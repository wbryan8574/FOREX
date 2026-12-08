import { NextResponse } from "next/server";
import { providerKey } from "../../../../lib/provider-keys";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Position = { symbol?: string; direction?: string; volume?: number; entryPrice?: number; currentPrice?: number; stopLoss?: number; takeProfit?: number; floatingPnl?: number };
export async function POST(request: Request) {
  try {
    const key = await providerKey(request, "nvidia");
    if (!key) return NextResponse.json({ detail: "Configure NVIDIA_API_KEY in Vercel or enter your NVIDIA key in Settings." }, { status: 503 });
    const body = await request.json(), raw = body?.account || {};
    const balance=Number(raw.balance), equity=Number(raw.equity), freeMargin=Number(raw.freeMargin);
    if (![balance,equity,freeMargin].every(Number.isFinite)||balance<0||equity<0||freeMargin<0) return NextResponse.json({detail:"Enter valid non-negative balance, equity and free-margin figures."},{status:400});
    const positions:Position[]=Array.isArray(body.positions)?body.positions.slice(0,100):[];
    const safePositions=positions.map(p=>({symbol:String(p.symbol||"Unknown").slice(0,20),direction:String(p.direction||"Unspecified").slice(0,12),volume:Number.isFinite(Number(p.volume))?Number(p.volume):null,entryPrice:Number.isFinite(Number(p.entryPrice))?Number(p.entryPrice):null,currentPrice:Number.isFinite(Number(p.currentPrice))?Number(p.currentPrice):null,stopLoss:Number.isFinite(Number(p.stopLoss))?Number(p.stopLoss):null,takeProfit:Number.isFinite(Number(p.takeProfit))?Number(p.takeProfit):null,floatingPnl:Number.isFinite(Number(p.floatingPnl))?Number(p.floatingPnl):null}));
    const marginLevel=raw.marginLevel===""||raw.marginLevel==null?null:Number(raw.marginLevel);
    const account={balance,equity,freeMargin,marginLevel:Number.isFinite(marginLevel)?marginLevel:null,currency:String(raw.currency||"USD").slice(0,6)};
    const model=process.env.LIGHTNING_MODEL||"nvidia/nemotron-3.5-lightning-30b-a3b";
    const response=await fetch((process.env.NVIDIA_BASE_URL||"https://integrate.api.nvidia.com/v1")+"/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},cache:"no-store",signal:AbortSignal.timeout(25000),body:JSON.stringify({model,temperature:0.1,max_tokens:1200,messages:[
      {role:"system",content:"You are a conservative trading-account risk analyst. Review this user-entered HFM account snapshot. It is manual data, not a live broker feed. Explain equity versus balance, free-margin pressure, reported margin level, position concentration, missing stop losses, and floating P/L if supplied. Flag missing or inconsistent data. Do not invent prices, positions, fees, or market news. Do not issue buy/sell instructions, predict returns, or claim certainty. State that the review is informational only and that the user should verify all figures in HFM."},
      {role:"user",content:JSON.stringify({account,positions:safePositions,source:"User-entered HFM snapshot",timestamp:new Date().toISOString()})}
    ]})});
    const data:any=await response.json().catch(()=>({}));
    if(!response.ok)return NextResponse.json({detail:data?.error?.message||"NVIDIA analysis failed (HTTP "+response.status+")."},{status:502});
    return NextResponse.json({analysis:data?.choices?.[0]?.message?.content||"No analysis text returned.",model,source:"User-entered HFM snapshot",readOnly:true},{headers:{"Cache-Control":"no-store"}});
  } catch(error) { return NextResponse.json({detail:error instanceof Error?error.message:"HFM account review failed."},{status:502}); }
}
