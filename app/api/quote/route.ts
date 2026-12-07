import { providerKey } from "../../../lib/provider-keys";
import {NextRequest,NextResponse} from "next/server";
export const runtime="nodejs";
export async function GET(request:NextRequest){
 const key=providerKey(request, "twelveData");
 if(!key)return NextResponse.json({detail:"TWELVE_DATA_API_KEY is missing from Vercel environment variables."},{status:503});
 const symbol=request.nextUrl.searchParams.get("symbol")||"";
 if(!/^[A-Z]{3}\/[A-Z]{3}$/.test(symbol))return NextResponse.json({detail:"Use a valid Forex symbol such as EUR/USD."},{status:400});
 try{
  const url=new URL("https://api.twelvedata.com/price");url.searchParams.set("symbol",symbol);
  const response=await fetch(url,{headers:{Authorization:"apikey "+key},cache:"no-store"});
  const payload:any=await response.json();
  if(!response.ok||payload?.status==="error"||payload?.code)return NextResponse.json({detail:payload?.message||"Twelve Data quote request failed."},{status:502});
  if(!payload?.price)return NextResponse.json({detail:"No live price returned for this symbol."},{status:404});
  return NextResponse.json({symbol,price:Number(payload.price),provider:"Twelve Data",as_of:new Date().toISOString()});
 }catch(error){return NextResponse.json({detail:error instanceof Error?error.message:"Twelve Data quote request failed."},{status:502});}
}