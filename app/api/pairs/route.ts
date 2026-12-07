import { providerKey } from "../../../lib/provider-keys";
import { NextResponse } from "next/server";
export const runtime = "nodejs";
export const revalidate = 300;
export async function GET(request: Request) {
  const key = providerKey(request, "twelveData");
  if (!key) return NextResponse.json({detail:"TWELVE_DATA_API_KEY is missing from Vercel environment variables."},{status:503});
  try {
    const response = await fetch("https://api.twelvedata.com/forex_pairs?format=JSON", {
      headers: { Authorization: "apikey " + key }, next: { revalidate: 300 }
    });
    const payload: any = await response.json();
    if (!response.ok || payload?.status === "error") return NextResponse.json({detail:payload?.message || "Twelve Data pair catalogue request failed."},{status:502});
    const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.forex_pairs) ? payload.forex_pairs : [];
    const pairs = rows.filter((x:any)=>x?.symbol).map((x:any)=>({
      symbol:x.symbol, group:x.currency_group || x.group || "Forex",
      base:x.currency_base || x.base_currency || x.symbol.split("/")[0],
      quote:x.currency_quote || x.quote_currency || x.symbol.split("/")[1]
    }));
    if (!pairs.length) return NextResponse.json({detail:"Twelve Data returned no Forex symbols. Check your API plan and response."},{status:502});
    return NextResponse.json({provider:"Twelve Data",count:pairs.length,as_of:new Date().toISOString(),pairs});
  } catch (error) {
    return NextResponse.json({detail:error instanceof Error?error.message:"Twelve Data request failed."},{status:502});
  }
}