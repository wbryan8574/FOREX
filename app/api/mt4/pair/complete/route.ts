import { createHash, createHmac } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function db() { if (!process.env.DATABASE_URL) throw new Error("Neon database is unavailable."); return neon(process.env.DATABASE_URL); }
const hash = (value:string) => createHash("sha256").update(value).digest("hex");

export async function POST(request:Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body.pairingCode !== "string" || typeof body.accountNumber !== "string" || typeof body.serverName !== "string" || typeof body.brokerCompany !== "string" || typeof body.accountCurrency !== "string") return NextResponse.json({error:"Pairing details are incomplete."},{status:400});
  const code = body.pairingCode.trim();
  const accountNumber = body.accountNumber.trim();
  const serverName = body.serverName.trim();
  const brokerCompany = body.brokerCompany.trim();
  const currency = body.accountCurrency.trim().toUpperCase();
  if (code.length < 20 || accountNumber.length < 1 || accountNumber.length > 32 || serverName.length < 1 || serverName.length > 160 || brokerCompany.length < 1 || brokerCompany.length > 120 || !/^[A-Z]{3,8}$/.test(currency)) return NextResponse.json({error:"Pairing details are invalid."},{status:400});
  try {
    const sql = db();
    const tokenSecret = process.env.NEON_AUTH_COOKIE_SECRET;
    if (!tokenSecret) throw new Error("MT4 token signing secret is unavailable.");
    // Deterministic per one-time challenge: safe retries return the same token
    // if MT4 received a successful response incompletely or the connection dropped.
    // The token is bound to the challenge, and the DB unique constraint prevents
    // the same challenge from registering a second broker account.
    const terminalToken = createHmac("sha256", tokenSecret)
      .update("forex-ai-mt4-terminal-v1:" + hash(code))
      .digest("base64url");
    // A fresh, owner-authorized one-time challenge may rotate the token for the
    // same broker account. It cannot take over an account owned by another user.
    const rows = await sql`
      WITH consumed AS (
        UPDATE forex_private.mt4_pairing_challenges
        SET consumed_at=COALESCE(consumed_at,now())
        WHERE challenge_hash=${hash(code)} AND platform='MT4' AND expires_at>now()
        RETURNING user_id,terminal_label
      ), upserted AS (
        INSERT INTO forex_private.mt4_terminals
          (user_id,platform,terminal_label,broker_company,server_name,account_number,account_currency,credential_hash,credential_created_at,revoked_at,last_seen_at)
        SELECT user_id,'MT4',terminal_label,${brokerCompany},${serverName},${accountNumber},${currency},${hash(terminalToken)},now(),NULL,NULL
        FROM consumed
        ON CONFLICT (platform,broker_company,server_name,account_number)
        DO UPDATE SET
          terminal_label=EXCLUDED.terminal_label,
          account_currency=EXCLUDED.account_currency,
          credential_hash=EXCLUDED.credential_hash,
          credential_created_at=now(),
          revoked_at=NULL,
          last_seen_at=NULL
        WHERE forex_private.mt4_terminals.user_id=EXCLUDED.user_id
        RETURNING id,user_id
      )
      SELECT id,user_id FROM upserted
    `;
    if (!rows.length) return NextResponse.json({error:"Pairing code is invalid, expired, already used, or the account is already registered to another FOREX AI user."},{status:409});
    const terminalId = String(rows[0].id);
    await sql`INSERT INTO forex_private.mt4_audit_events (actor_user_id,terminal_id,event_type,outcome,metadata_json) VALUES (${rows[0].user_id},${terminalId},'terminal_paired','paired',${JSON.stringify({platform:"MT4",brokerCompany,serverName,accountNumber})}::jsonb)`;
    return NextResponse.json({ok:true,terminalId,terminalToken,readOnly:true,executionEnabled:false,message:"Terminal paired. Its persistent token is stored locally in MT4. A one-time pairing code is not needed for normal reconnects."},{headers:{"Cache-Control":"no-store"}});
  } catch {
    return NextResponse.json({error:"MT4 pairing failed. Verify the account identity and database availability."},{status:503});
  }
}
