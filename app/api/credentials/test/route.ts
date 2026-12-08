import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { providerKey } from "@/lib/provider-keys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_EMAIL = "bry.waf@gmail.com";
const DEFAULT_NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1";
const DEFAULT_LIGHTNING = "nvidia/nemotron-3.5-lightning-30b-a3b";
const DEFAULT_SUPER = "nvidia/nemotron-3.5-super-vl-120b-a12b";
const TWELVE_DATA_BASE_URL = "https://api.twelvedata.com";

async function readResponse(response: Response) {
  const raw = await response.text();
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return { message: raw.slice(0, 500) || "The provider returned an empty response." };
  }
}

async function testTwelveData(key: string) {
  let response: Response;
  try {
    response = await fetch(TWELVE_DATA_BASE_URL + "/forex_pairs", {
      method: "GET",
      headers: { Authorization: "apikey " + key, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(20000)
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network request failed.";
    throw new Error(message.includes("timeout") ? "Twelve Data timed out after 20 seconds." : "Twelve Data could not be reached: " + message);
  }

  const data = await readResponse(response);
  if (!response.ok || data?.status === "error" || data?.code) {
    const detail = data?.message || data?.message?.[0] || "Provider returned HTTP " + response.status + ".";
    throw new Error("Twelve Data: " + detail);
  }

  const pairs = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
  if (!pairs.length) {
    throw new Error("Twelve Data responded, but its forex-pairs catalogue was empty or unavailable.");
  }

  return pairs.length;
}

async function testNvidiaModel(baseUrl: string, key: string, model: string) {
  let response: Response;
  try {
    response = await fetch(baseUrl.replace(/\\/+$/, "") + "/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "Reply with OK." }],
        max_tokens: 8,
        temperature: 0
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(25000)
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network request failed.";
    throw new Error(message.includes("timeout") ? model + " timed out after 25 seconds." : model + " could not be reached: " + message);
  }

  const data = await readResponse(response);
  if (!response.ok) {
    const detail = data?.error?.message || data?.message || data?.detail || "Provider returned HTTP " + response.status + ".";
    throw new Error(model + ": " + detail);
  }
  if (!data?.choices?.[0]?.message) {
    throw new Error(model + " responded, but its response did not contain a chat completion.");
  }
}

export async function POST(request: NextRequest) {
  try {
    const { data } = await auth.getSession();
    if (!data?.user || data.user.email?.toLowerCase() !== ALLOWED_EMAIL) {
      return NextResponse.json({ ok: false, detail: "Not authorised." }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const provider = body?.provider;
    if (provider !== "twelveData" && provider !== "nvidia") {
      return NextResponse.json({ ok: false, detail: "Choose Twelve Data or NVIDIA to run this provider test." }, { status: 400 });
    }

    const suppliedKey = typeof body?.key === "string" ? body.key.trim() : "";
    if (suppliedKey.length > 500 || /[\\r\\n]/.test(suppliedKey)) {
      return NextResponse.json({ ok: false, detail: "The API key format is invalid." }, { status: 400 });
    }

    // A blank key reuses the encrypted credential saved for this account.
    const key = suppliedKey || await providerKey(request, provider);
    if (!key) {
      const label = provider === "twelveData" ? "Twelve Data" : "NVIDIA";
      return NextResponse.json({ ok: false, detail: "No " + label + " key is saved for this account. Enter it and select Save securely first." }, { status: 400 });
    }

    if (provider === "twelveData") {
      const pairCount = await testTwelveData(key);
      return NextResponse.json({
        ok: true,
        provider: "Twelve Data",
        detail: "Connected. Twelve Data returned its forex-pairs catalogue (" + pairCount + " pairs)."
      }, { headers: { "Cache-Control": "no-store" } });
    }

    const baseUrl = process.env.NVIDIA_BASE_URL || DEFAULT_NVIDIA_BASE_URL;
    const lightningModel = process.env.LIGHTNING_MODEL || DEFAULT_LIGHTNING;
    const superModel = process.env.SUPER_MODEL || DEFAULT_SUPER;
    await testNvidiaModel(baseUrl, key, lightningModel);
    await testNvidiaModel(baseUrl, key, superModel);

    return NextResponse.json({
      ok: true,
      provider: "NVIDIA",
      detail: "Both NVIDIA model endpoints responded successfully: " + lightningModel + " and " + superModel + "."
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unexpected provider test failure.";
    return NextResponse.json({ ok: false, detail }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
