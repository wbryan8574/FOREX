import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { NextResponse } from "next/server";
export const runtime="nodejs"; export const dynamic="force-dynamic";
const digest=(v:string)=>createHash("sha256").update(v).digest("hex");
function db(){if(!process.env.DATABASE_URL)throw new Error("Neon database is unavailable.");return neon(process.env.DATABASE_URL);}
export async function POST(request:Request){
 const h=request.headers.get("authorization")||"",token=h.startsWith("Bearer ")?h.slice(7).trim():"";
 const b=await request.json().catch(()=>null);
 if(token.length<32||!b||typeof b.commandId!=="string"||!["executed","rejected"].includes(b.status))return NextResponse.json({error:"Invalid acknowledgement."},{status:400});
 try{
  const sql=db();
  const t=await sql`SELECT id,user_id FROM forex_private.mt4_terminals WHERE credential_hash=${digest(token)} AND revoked_at IS NULL LIMIT 1`;
  if(!t.length)return NextResponse.json({error:"Terminal credential is invalid or revoked."},{status:401});
  const ticket=Number.isSafeInteger(Number(b.ticket))&&Number(b.ticket)>0?Number(b.ticket):null;
  const result=await sql`UPDATE forex_private.mt4_trade_commands SET status=${b.status},completed_at=now(),broker_ticket=${ticket},result_message=${String(b.message||"").slice(0,500)} WHERE id=${b.commandId} AND terminal_id=${t[0].id} AND status='leased' AND expires_at>now() RETURNING id`;
  if(!result.length)return NextResponse.json({error:"Instruction is expired, already completed, or not assigned to this terminal."},{status:409});
  await sql`INSERT INTO forex_private.mt4_audit_events (actor_user_id,terminal_id,event_type,outcome,metadata_json) VALUES (${t[0].user_id},${t[0].id},'trade_instruction_acknowledged',${b.status==='executed'?'accepted':'rejected'},${JSON.stringify({commandId:b.commandId,ticket,message:String(b.message||"").slice(0,300)})}::jsonb)`;
  return NextResponse.json({ok:true,status:b.status},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Could not record MT4 acknowledgement."},{status:503});}
}
