import { NextResponse } from "next/server";
import { checkEconomicCalendar } from "@/lib/economic-calendar";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(){
 const result=await checkEconomicCalendar("EUR/USD");
 return NextResponse.json({provider:result.provider,configured:result.configured,verified:result.verified,status:!result.configured?"not_configured":!result.verified?"unavailable":result.blackout?"blackout":"clear",fetchedAt:result.fetchedAt,events:result.relevantEvents,blockingEvents:result.blockingEvents,reason:result.reason},{headers:{"Cache-Control":"no-store"}});
}
