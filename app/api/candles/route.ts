import { providerKey } from "../../../lib/provider-keys";
import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";
export async function GET(request:NextRequest) {
  const key=providerKey(request, "twelveData");
  if(!key) return NextResponse.json({detail:"TWELVE_DATA_API_KEY is missing from Vercel environment variables."},{status:503});
  const params=request.nextUrl.searchParams;
  const symbol=params.get("symbol") || "";
  const interval=params.get("interval") || "1h";
  const outputsize=Math.max(50,Math.min(5000,Number(params.get("outputsize")||250)));
  if(!/^[A-Z]{3}\/[A-Z]{3}$/.test(symbol)) return NextResponse.json({detail:"Use a valid Forex symbol such as EUR/USD."},{status:400});
  if(!["15min","1h","4h","1day"].includes(interval)) return NextResponse.json({detail:"Supported intervals: 15min, 1h, 4h, 1day."},{status:400});
  try {
    const url=new URL("https://api.twelvedata.com/time_series");
    url.searchParams.set("symbol",symbol);url.searchParams.set("interval",interval);
    url.searchParams.set("outputsize",String(outputsize));url.searchParams.set("format","JSON");
    const response=await fetch(url,{headers:{Authorization:"apikey "+key},cache:"no-store"});
    const payload:any=await response.json();
    if(!response.ok || payload?.status==="error") return NextResponse.json({detail:payload?.message||"Twelve Data candle request failed."},{status:502});
    const values=Array.isArray(payload?.values)?payload.values:[];
    if(!values.length) return NextResponse.json({detail:"No candle data returned for this symbol, interval or subscription."},{status:404});
    return NextResponse.json({symbol,interval,provider:"Twelve Data",meta:payload.meta||{},values,as_of:values[0].datetime});
  } catch(error) {
    return NextResponse.json({detail:error instanceof Error?error.message:"Twelve Data request failed."},{status:502});
  }
}