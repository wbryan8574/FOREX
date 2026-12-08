import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth/server";

const ALLOWED_EMAIL = "bry.waf@gmail.com";
const DEVICE_COOKIE = "forex_trusted_device";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function POST() {
  const { data: session } = await auth.getSession();
  if (!session?.user || session.user.email?.toLowerCase() !== ALLOWED_EMAIL) {
    return NextResponse.json({ error: "This email is not authorised for FOREX AI." }, { status: 403 });
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) return NextResponse.json({ error: "Private device registry is unavailable." }, { status: 503 });

  const cookieStore = await cookies();
  const existingToken = cookieStore.get(DEVICE_COOKIE)?.value;
  const sql = neon(databaseUrl);

  if (existingToken) {
    const rows = await sql`SELECT token_hash FROM forex_private.trusted_devices WHERE user_id = ${session.user.id} LIMIT 1`;
    if (rows.length && safeEqual(hashToken(existingToken), String(rows[0].token_hash))) {
      await sql`UPDATE forex_private.trusted_devices SET last_seen_at = now() WHERE user_id = ${session.user.id}`;
      return NextResponse.json({ ok: true, trusted: true });
    }
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  await sql`INSERT INTO forex_private.trusted_devices (user_id, token_hash) VALUES (${session.user.id}, ${tokenHash}) ON CONFLICT (user_id) DO NOTHING`;
  const rows = await sql`SELECT token_hash FROM forex_private.trusted_devices WHERE user_id = ${session.user.id} LIMIT 1`;

  if (!rows.length || !safeEqual(tokenHash, String(rows[0].token_hash))) {
    return NextResponse.json({ error: "This account is already bound to a different laptop browser. Access from this device is blocked." }, { status: 403 });
  }

  const response = NextResponse.json({ ok: true, trusted: true, enrolled: true });
  response.cookies.set(DEVICE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: COOKIE_MAX_AGE
  });
  return response;
}
