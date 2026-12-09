import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const digest=(v:string)=>createHash("sha256").update(v).digest("hex");
function db(){if(!process.env.DATABASE_URL)throw new Error("Neon database is unavailable.");return neon(process.env.DATABASE_URL);}
export async function POST(request:Request){
  const authHeader=request.headers.get("authorization")||"";
  const token=authHeader.startsWith("Bearer ")?authHeader.slice(7).trim():"";
  const requestId=request.headers.get("x-forex-request-id")||"";
  const stamp=Number(request.headers.get("x-forex-timestamp")||0);
  if(token.length<32||requestId.length<16||requestId.length>128||!Number.isFinite(stamp)||Math.abs(Date.now()-stamp)>120000)return NextResponse.json({error:"Invalid terminal authentication or request timestamp."},{status:401});
  const body=await request.json().catch(()=>null);
  const a=body?.account, s=body?.snapshot;
  if(!a||!s||typeof a.accountNumber!=="string"||typeof a.serverName!=="string"||typeof a.brokerCompany!=="string"||typeof s.connected!=="boolean"||![s.balance,s.equity,s.margin,s.freeMargin].every((n:any)=>typeof n==="number"&&Number.isFinite(n)&&n>=0)||!Array.isArray(s.positions)||s.positions.length>100||typeof s.symbol!=="string")return NextResponse.json({error:"Invalid MT4 telemetry payload."},{status:400});
  try{
    const sql=db();
    const rows=await sql`SELECT id,user_id,account_number,server_name,broker_company FROM forex_private.mt4_terminals WHERE credential_hash=${digest(token)} AND revoked_at IS NULL LIMIT 1`;
    if(!rows.length)return NextResponse.json({error:"Terminal credential is invalid or revoked."},{status:401});
    const t=rows[0];
    if(String(t.account_number)!==a.accountNumber||String(t.server_name)!==a.serverName||String(t.broker_company)!==a.brokerCompany)return NextResponse.json({error:"MT4 account identity changed. Revoke and pair this terminal again."},{status:403});
    const nonce=await sql`INSERT INTO forex_private.mt4_request_nonces (terminal_id,request_id,request_timestamp,expires_at) VALUES (${t.id},${requestId},to_timestamp(${stamp/1000}),now()+interval '5 minutes') ON CONFLICT (terminal_id,request_id) DO NOTHING RETURNING id`;
    if(!nonce.length)return NextResponse.json({error:"Duplicate request rejected."},{status:409});
    const positions=JSON.stringify(s.positions.map((p:any)=>({ticket:Number(p.ticket),symbol:String(p.symbol||"").slice(0,32),type:String(p.type||"").slice(0,16),lots:Number(p.lots),openPrice:Number(p.openPrice),stopLoss:Number(p.stopLoss||0),takeProfit:Number(p.takeProfit||0),profit:Number(p.profit||0)})));
    const instruments=Array.isArray(s.instruments)?s.instruments.slice(0,10).map((q:any)=>({
      symbol:String(q.symbol||"").slice(0,32),available:Boolean(q.available),
      bid:Number(q.bid)||0,ask:Number(q.ask)||0,spreadPoints:Number(q.spreadPoints)||0,
      digits:Number(q.digits)||0,point:Number(q.point)||0,quoteTime:Number(q.quoteTime)||0,
      tradeAllowed:Boolean(q.tradeAllowed)
    })).filter((q:any)=>q.symbol):[];
    const meta=JSON.stringify({symbol:s.symbol,bid:Number(s.bid)||0,ask:Number(s.ask)||0,spreadPoints:Number(s.spreadPoints)||0,digits:Number(s.digits)||0,leverage:Number(s.leverage)||0,tradeAllowed:Boolean(s.tradeAllowed),expertEnabled:Boolean(s.expertEnabled),instruments});
    await sql`INSERT INTO forex_private.mt4_snapshots (terminal_id,terminal_time,connection_state,trade_allowed,expert_enabled,balance,equity,margin,free_margin,margin_level,positions_json,symbol_metadata_json) VALUES (${t.id},now(),${s.connected},${Boolean(s.tradeAllowed)},${Boolean(s.expertEnabled)},${s.balance},${s.equity},${s.margin},${s.freeMargin},${Number(s.marginLevel)||null},${positions}::jsonb,${meta}::jsonb)`;
    await sql`UPDATE forex_private.mt4_terminals SET last_seen_at=now() WHERE id=${t.id}`;
    return NextResponse.json({ok:true,terminalId:t.id,serverTime:new Date().toISOString()},{headers:{"Cache-Control":"no-store"}});
  }catch{
    return NextResponse.json({error:"MT4 heartbeat could not be stored."},{status:503});
  }
}
