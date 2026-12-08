import { randomBytes, createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const ALLOWED_EMAIL = "bry.waf@gmail.com";
function db() { if (!process.env.DATABASE_URL) throw new Error("Neon database is unavailable."); return neon(process.env.DATABASE_URL); }

export async function POST(request: Request) {
  const { data } = await auth.getSession();
  if (!data?.user || data.user.email?.toLowerCase() !== ALLOWED_EMAIL) return NextResponse.json({ error: "Not authorised." }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const label = typeof body?.terminalLabel === "string" ? body.terminalLabel.trim().slice(0, 80) : "HFM MT4";
  if (!label) return NextResponse.json({ error: "Enter a terminal name." }, { status: 400 });
  try {
    const code = randomBytes(18).toString("base64url");
    const hash = createHash("sha256").update(code).digest("hex");
    const sql = db();
    await sql`UPDATE forex_private.mt4_pairing_challenges SET consumed_at = now() WHERE user_id = ${data.user.id} AND consumed_at IS NULL`;
    await sql`INSERT INTO forex_private.mt4_pairing_challenges (challenge_hash,user_id,platform,terminal_label,expires_at) VALUES (${hash},${data.user.id},'MT4',${label},now()+interval '10 minutes')`;
    await sql`INSERT INTO forex_private.mt4_audit_events (actor_user_id,event_type,outcome,metadata_json) VALUES (${data.user.id},'pairing_challenge_created','accepted',${JSON.stringify({terminalLabel:label})}::jsonb)`;
    return NextResponse.json({ ok:true, pairingCode:code, expiresInSeconds:600, terminalLabel:label }, { headers: { "Cache-Control":"no-store" } });
  } catch {
    return NextResponse.json({ error:"Could not create an MT4 pairing challenge. Check the FOREX AI database connection." }, { status:503 });
  }
}
