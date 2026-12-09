import { NextResponse } from "next/server";
import { checkEconomicCalendar } from "@/lib/economic-calendar";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const symbol=new URL(request.url).searchParams.get("symbol")||"EUR/USD";
 const result=await checkEconomicCalendar(symbol);
 return NextResponse.json({provider:result.provider,configured:result.configured,verified:result.verified,status:!result.configured?"not_configured":!result.verified?"unavailable":result.blackout?"blackout":"clear",fetchedAt:result.fetchedAt,events:result.relevantEvents,blockingEvents:result.blockingEvents,reason:result.reason,sourceUrl:"https://nfs.faireconomy.media/ff_calendar_thisweek.json"},{headers:{"Cache-Control":"no-store"}});
}
