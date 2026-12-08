import { createHash, timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";

const ALLOWED_EMAIL = "bry.waf@gmail.com";
const DEVICE_COOKIE = "forex_trusted_device";
const authMiddleware = auth.middleware({
  loginUrl: "/auth/sign-in",
  publicRoutes: ["/auth/sign-in", "/auth/device-required", "/api/device/enroll"]
});

function matchesHash(token: string, storedHash: string) {
  const actual = createHash("sha256").update(token).digest();
  const expected = Buffer.from(storedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export default async function proxy(request: NextRequest) {
  if (request.headers.has("Next-Action")) return;

  const path = request.nextUrl.pathname;
  const authResponse = await authMiddleware(request);
  if (authResponse && authResponse.status >= 300 && authResponse.status < 400) return authResponse;

  if (path === "/auth/sign-in" || path.startsWith("/api/auth/") || path === "/api/auth" ||
      path === "/api/device/enroll" || path === "/auth/device-required") {
    return authResponse;
  }

  const { data: session } = await auth.getSession();
  if (!session?.user) return authResponse;
  if (session.user.email?.toLowerCase() !== ALLOWED_EMAIL) {
    return NextResponse.redirect(new URL("/auth/sign-in?error=not_authorised", request.url));
  }

  const token = request.cookies.get(DEVICE_COOKIE)?.value;
  const databaseUrl = process.env.DATABASE_URL;
  if (!token || !databaseUrl) {
    return NextResponse.redirect(new URL("/auth/device-required", request.url));
  }

  try {
    const sql = neon(databaseUrl);
    const rows = await sql`SELECT token_hash FROM forex_private.trusted_devices WHERE user_id = ${session.user.id} LIMIT 1`;
    if (!rows.length || !matchesHash(token, String(rows[0].token_hash))) {
      return NextResponse.redirect(new URL("/auth/device-required", request.url));
    }
    return authResponse;
  } catch {
    return NextResponse.redirect(new URL("/auth/device-required?error=check", request.url));
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"]
};
