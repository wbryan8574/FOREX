import { neon } from "@neondatabase/serverless";
import { auth } from "@/lib/auth/server";
import { decryptCredential } from "@/lib/credential-crypto";

export async function providerKey(request: Request, name: "twelveData" | "nvidia") {
  const header = name === "twelveData" ? "x-twelve-data-key" : "x-nvidia-api-key";
  const fromRequest = request.headers.get(header)?.trim();
  if (fromRequest && fromRequest.length <= 500 && !/[\r\n]/.test(fromRequest)) return fromRequest;
  const fromEnvironment = name === "twelveData" ? process.env.TWELVE_DATA_API_KEY : process.env.NVIDIA_API_KEY;
  if (fromEnvironment) return fromEnvironment;
  try {
    const { data } = await auth.getSession();
    if (!data?.user || data.user.email?.toLowerCase() !== "bry.waf@gmail.com" || !process.env.DATABASE_URL) return "";
    const sql = neon(process.env.DATABASE_URL);
    const rows = await sql`SELECT ciphertext, iv, auth_tag FROM forex_private.provider_credentials WHERE user_id = ${data.user.id} AND provider = ${name} LIMIT 1`;
    if (!rows.length) return "";
    return decryptCredential(rows[0] as { ciphertext: string; iv: string; auth_tag: string });
  } catch {
    return "";
  }
}