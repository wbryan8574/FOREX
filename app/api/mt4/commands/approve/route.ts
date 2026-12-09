import { neon } from "@neondatabase/serverless";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { checkEconomicCalendar } from "@/lib/economic-calendar";
export const runtime="nodejs"; export const dynamic="force-dynamic";
const ALLOWED_EMAIL="bry.waf@gmail.com";
function db(){if(!process.env.DATABASE_URL)throw new Error("Neon database is unavailable.");return neon(process.env.DATABASE_URL);}
export async function POST(request:Request){
 if(process.env.MT4_EXECUTION_ENABLED!=="true"||process.env.MT4_DEMO_VALIDATED!=="true")return NextResponse.json({error:"MT4 execution is locked until execution is enabled and the demo-validation gate has been completed."},{status:423});
 const {data}=await auth.getSession(); if(!data?.user||data.user.email?.toLowerCase()!==ALLOWED_EMAIL)return NextResponse.json({error:"Not authorised."},{status:403});
 const b=await request.json().catch(()=>null);
 if(!b||b.approved!==true||typeof b.terminalId!=="string"||typeof b.symbol!=="string"||!["BUY","SELL"].includes(b.side)||!["lots","stopLoss","takeProfit","maxEntryPrice","plannedRiskCash"].every(k=>Number.isFinite(Number(b[k]))&&Number(b[k])>0))return NextResponse.json({error:"A complete, explicitly approved trade proposal is required."},{status:400});
 const lots=Number(b.lots),sl=Number(b.stopLoss),tp=Number(b.takeProfit),entry=Number(b.maxEntryPrice),risk=Number(b.plannedRiskCash);
 const calendar=await checkEconomicCalendar(b.symbol);
 if(!calendar.verified)return NextResponse.json({error:"Economic calendar is unavailable or unverified. "+(calendar.reason||"")},{status:423});
 if(calendar.blackout)return NextResponse.json({error:"High-impact event blackout is active for this instrument.",events:calendar.blockingEvents},{status:423});
 if(lots>100||b.symbol.length>32||risk<=0)return NextResponse.json({error:"Trade proposal values are outside supported limits."},{status:400});
 try{
  const sql=db();
  const rows=await sql`SELECT t.id,s.equity,s.open_positions_count,d.equity AS day_start_equity FROM forex_private.mt4_terminals t JOIN LATERAL (SELECT equity,jsonb_array_length(COALESCE(positions_json,'[]'::jsonb)) AS open_positions_count FROM forex_private.mt4_snapshots WHERE terminal_id=t.id ORDER BY received_at DESC LIMIT 1) s ON true LEFT JOIN LATERAL (SELECT equity FROM forex_private.mt4_snapshots WHERE terminal_id=t.id AND received_at>=date_trunc('day',now()) ORDER BY received_at ASC LIMIT 1) d ON true WHERE t.id=${b.terminalId} AND t.user_id=${data.user.id} AND t.revoked_at IS NULL AND t.last_seen_at>now()-interval '90 seconds' LIMIT 1`;
  if(!rows.length)return NextResponse.json({error:"The selected MT4 terminal is offline or has no fresh account snapshot."},{status:409});
  const equity=Number(rows[0].equity),dayStartEquity=Number(rows[0].day_start_equity),openPositions=Number(rows[0].open_positions_count);
  if(!Number.isFinite(equity)||equity<=0||risk>equity*0.0025+0.000001)return NextResponse.json({error:"Planned risk exceeds the 0.25% account-equity limit."},{status:400});
  if(!Number.isFinite(dayStartEquity)||dayStartEquity<=0)return NextResponse.json({error:"No same-day MT4 equity baseline is available. Execution remains blocked until a daily baseline is recorded."},{status:423});
  if(equity<=dayStartEquity*0.99)return NextResponse.json({error:"The 1% daily loss limit has been reached. New trades are blocked for the rest of the day."},{status:423});
  if(!Number.isFinite(openPositions)||openPositions>=2)return NextResponse.json({error:"Maximum of two simultaneous positions reached."},{status:423});
  if(b.side==="BUY"&&!(sl<entry&&tp>entry))return NextResponse.json({error:"BUY orders require stop-loss below and take-profit above the approved entry."},{status:400});
  if(b.side==="SELL"&&!(sl>entry&&tp<entry))return NextResponse.json({error:"SELL orders require stop-loss above and take-profit below the approved entry."},{status:400});
  const plannedReward=b.side==="BUY"?tp-entry:entry-tp,plannedLoss=b.side==="BUY"?entry-sl:sl-entry;
  if(plannedLoss<=0||plannedReward<plannedLoss*2)return NextResponse.json({error:"Trade proposal does not meet the minimum 1:2 reward-to-risk requirement."},{status:400});
  const expiry=Math.min(300,Math.max(30,Number(b.expirySeconds)||120));
  const result=await sql`INSERT INTO forex_private.mt4_trade_commands (terminal_id,created_by,symbol,side,order_type,lots,stop_loss,take_profit,max_entry_price,planned_risk_cash,equity_at_approval,expires_at) VALUES (${b.terminalId},${data.user.id},${b.symbol.trim()},${b.side},'MARKET',${lots},${sl},${tp},${entry},${risk},${equity},now()+(${expiry}::text||' seconds')::interval) RETURNING id,expires_at`;
  await sql`INSERT INTO forex_private.mt4_audit_events (actor_user_id,terminal_id,event_type,outcome,metadata_json) VALUES (${data.user.id},${b.terminalId},'trade_instruction_approved','accepted',${JSON.stringify({commandId:result[0].id,symbol:b.symbol,side:b.side,lots,plannedRiskCash:risk,equityAtApproval:equity})}::jsonb)`;
  return NextResponse.json({ok:true,commandId:result[0].id,expiresAt:result[0].expires_at,status:"pending",executionEnabledByUser:true},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Could not queue the approved MT4 instruction."},{status:503});}
}
