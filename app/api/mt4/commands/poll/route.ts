import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { NextResponse } from "next/server";
import { checkEconomicCalendar } from "@/lib/economic-calendar";
export const runtime="nodejs"; export const dynamic="force-dynamic";
const digest=(v:string)=>createHash("sha256").update(v).digest("hex");
function db(){if(!process.env.DATABASE_URL)throw new Error("Neon database is unavailable.");return neon(process.env.DATABASE_URL);}
export async function GET(request:Request){
 if(process.env.MT4_EXECUTION_ENABLED!=="true"||process.env.MT4_DEMO_VALIDATED!=="true")return NextResponse.json({ok:true,command:null,executionLocked:true,reason:"Execution or demo-validation gate is disabled."},{headers:{"Cache-Control":"no-store"}});
 const h=request.headers.get("authorization")||"",token=h.startsWith("Bearer ")?h.slice(7).trim():"";
 const rid=request.headers.get("x-forex-request-id")||"",stamp=Number(request.headers.get("x-forex-timestamp")||0);
 if(token.length<32||rid.length<16||rid.length>128||!Number.isFinite(stamp)||Math.abs(Date.now()-stamp)>120000)return NextResponse.json({error:"Invalid terminal authentication."},{status:401});
 try{
  const sql=db(),ts=await sql`SELECT id FROM forex_private.mt4_terminals WHERE credential_hash=${digest(token)} AND revoked_at IS NULL LIMIT 1`;
  if(!ts.length)return NextResponse.json({error:"Terminal credential is invalid or revoked."},{status:401});
  const terminalId=ts[0].id;
  const calendar=await checkEconomicCalendar("EUR/USD");
  if(!calendar.verified||calendar.blackout)return NextResponse.json({ok:true,command:null,executionLocked:true,reason:!calendar.verified?"Economic calendar unavailable or unverified.": "High-impact event blackout is active.",events:calendar.blockingEvents},{headers:{"Cache-Control":"no-store"}});
  const nonce=await sql`INSERT INTO forex_private.mt4_request_nonces (terminal_id,request_id,request_timestamp,expires_at) VALUES (${terminalId},${rid},to_timestamp(${stamp/1000}),now()+interval '5 minutes') ON CONFLICT (terminal_id,request_id) DO NOTHING RETURNING id`;
  if(!nonce.length)return NextResponse.json({error:"Duplicate request rejected."},{status:409});
  await sql`UPDATE forex_private.mt4_trade_commands SET status='expired',completed_at=now() WHERE terminal_id=${terminalId} AND status IN ('pending','leased') AND expires_at<=now()`;
  const commands=await sql`UPDATE forex_private.mt4_trade_commands SET status='leased',leased_at=now() WHERE id=(SELECT id FROM forex_private.mt4_trade_commands WHERE terminal_id=${terminalId} AND expires_at>now() AND (status='pending' OR (status='leased' AND leased_at<now()-interval '20 seconds')) ORDER BY created_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id,symbol,side,order_type,lots,stop_loss,take_profit,max_entry_price,planned_risk_cash,equity_at_approval,expires_at`;
  return NextResponse.json({ok:true,command:commands[0]||null,serverTime:new Date().toISOString()},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Could not retrieve MT4 instructions."},{status:503});}
}
