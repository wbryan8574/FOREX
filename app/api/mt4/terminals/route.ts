import { neon } from "@neondatabase/serverless";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
export const runtime="nodejs"; export const dynamic="force-dynamic";
const ALLOWED_EMAIL="bry.waf@gmail.com";
function db(){if(!process.env.DATABASE_URL)throw new Error("Neon database is unavailable.");return neon(process.env.DATABASE_URL);}
async function owner(){const {data}=await auth.getSession();return data?.user&&data.user.email?.toLowerCase()===ALLOWED_EMAIL?data.user:null;}
export async function GET(){
 const user=await owner();if(!user)return NextResponse.json({error:"Not authorised."},{status:403});
 try{
  const sql=db();
  const rows=await sql`SELECT t.id,t.terminal_label,t.broker_company,t.server_name,t.account_number,t.account_currency,t.created_at,t.last_seen_at,t.revoked_at,s.balance,s.equity,s.margin,s.free_margin,s.margin_level,s.positions_json,s.symbol_metadata_json FROM forex_private.mt4_terminals t LEFT JOIN LATERAL (SELECT * FROM forex_private.mt4_snapshots WHERE terminal_id=t.id ORDER BY received_at DESC LIMIT 1) s ON true WHERE t.user_id=${user.id} ORDER BY t.created_at DESC`;
  return NextResponse.json({terminals:rows.map((r:any)=>({...r,online:!r.revoked_at&&r.last_seen_at?Date.now()-new Date(r.last_seen_at).getTime()<90000:false}))},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Could not load paired MT4 terminals."},{status:503});}
}
export async function DELETE(request:Request){
 const user=await owner();if(!user)return NextResponse.json({error:"Not authorised."},{status:403});
 const body=await request.json().catch(()=>null);if(typeof body?.terminalId!=="string")return NextResponse.json({error:"Terminal ID is required."},{status:400});
 try{
  const sql=db();
  const rows=await sql`UPDATE forex_private.mt4_terminals SET revoked_at=now() WHERE id=${body.terminalId} AND user_id=${user.id} AND revoked_at IS NULL RETURNING id`;
  if(!rows.length)return NextResponse.json({error:"Terminal not found or already revoked."},{status:404});
  await sql`UPDATE forex_private.mt4_trade_commands SET status='rejected',completed_at=now(),result_message='Terminal revoked by account owner.' WHERE terminal_id=${body.terminalId} AND status IN ('pending','leased')`;
  await sql`INSERT INTO forex_private.mt4_audit_events (actor_user_id,terminal_id,event_type,outcome,metadata_json) VALUES (${user.id},${body.terminalId},'terminal_revoked','revoked','{}'::jsonb)`;
  return NextResponse.json({ok:true});
 }catch{return NextResponse.json({error:"Could not revoke MT4 terminal."},{status:503});}
}
