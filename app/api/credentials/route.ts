import { NextRequest, NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { auth } from "@/lib/auth/server";
import { encryptCredential } from "@/lib/credential-crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const ALLOWED_EMAIL = "bry.waf@gmail.com";
const providers = ["twelveData", "nvidia"] as const;

async function owner() {
  const { data } = await auth.getSession();
  if (!data?.user || data.user.email?.toLowerCase() !== ALLOWED_EMAIL) return null;
  return data.user;
}
function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Neon database is not configured.");
  return neon(url);
}

export async function GET() {
  const user = await owner();
  if (!user) return NextResponse.json({ error: "Not authorised." }, { status: 403 });
  try {
    const sql = database();
    const rows = await sql`SELECT provider FROM forex_private.provider_credentials WHERE user_id = ${user.id}`;
    const saved = new Set(rows.map((row: any) => String(row.provider)));
    return NextResponse.json({ saved: { twelveData: saved.has("twelveData") || Boolean(process.env.TWELVE_DATA_API_KEY), nvidia: saved.has("nvidia") || Boolean(process.env.NVIDIA_API_KEY) } }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not read saved provider settings." }, { status: 503 });
  }
}

export async function PUT(request: NextRequest) {
  const user = await owner();
  if (!user) return NextResponse.json({ error: "Not authorised." }, { status: 403 });
  try {
    const body = await request.json();
    const sql = database();
    let saved = 0;
    for (const provider of providers) {
      const key = typeof body?.[provider] === "string" ? body[provider].trim() : "";
      if (!key) continue;
      if (key.length > 500 || /[\r\n]/.test(key)) return NextResponse.json({ error: "One of the API keys is invalid." }, { status: 400 });
      const encrypted = encryptCredential(key);
      await sql`INSERT INTO forex_private.provider_credentials (user_id, provider, ciphertext, iv, auth_tag, updated_at)
        VALUES (${user.id}, ${provider}, ${encrypted.ciphertext}, ${encrypted.iv}, ${encrypted.authTag}, now())
        ON CONFLICT (user_id, provider) DO UPDATE SET ciphertext = EXCLUDED.ciphertext, iv = EXCLUDED.iv, auth_tag = EXCLUDED.auth_tag, updated_at = now()`;
      saved++;
    }
    if (!saved) return NextResponse.json({ error: "Enter at least one API key before saving." }, { status: 400 });
    return NextResponse.json({ ok: true, saved: true, updated: saved }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Could not securely save API keys. Check the server encryption configuration." }, { status: 503 });
  }
}

export async function DELETE() {
  const user = await owner();
  if (!user) return NextResponse.json({ error: "Not authorised." }, { status: 403 });
  try {
    const sql = database();
    await sql`DELETE FROM forex_private.provider_credentials WHERE user_id = ${user.id}`;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not clear saved API keys." }, { status: 503 });
  }
}