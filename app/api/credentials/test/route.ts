import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth/server";
import { providerKey } from "@/lib/provider-keys";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_EMAIL = "bry.waf@gmail.com";
const DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1";
const DEFAULT_LIGHTNING = "nvidia/nemotron-3.5-lightning-30b-a3b";
const DEFAULT_SUPER = "nvidia/nemotron-3.5-super-vl-120b-a12b";

async function readResponse(response: Response) {
  const raw = await response.text();
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return { message: raw.slice(0, 500) || "The provider returned an empty response." };
  }
}

async function testModel(baseUrl: string, key: string, model: string) {
  let response: Response;
  try {
    response = await fetch(baseUrl.replace(/\/+$/, "") + "/chat/completions", {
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
    if (body?.provider !== "nvidia") {
      return NextResponse.json({ ok: false, detail: "Choose NVIDIA to run this provider test." }, { status: 400 });
    }

    const suppliedKey = typeof body?.key === "string" ? body.key.trim() : "";
    if (suppliedKey.length > 500 || /[\r\n]/.test(suppliedKey)) {
      return NextResponse.json({ ok: false, detail: "The API key format is invalid." }, { status: 400 });
    }

    // If the key field is blank, retrieve the already-encrypted account key on the server.
    const key = suppliedKey || await providerKey(request, "nvidia");
    if (!key) {
      return NextResponse.json({ ok: false, detail: "No NVIDIA key is saved for this account. Enter it and select Save securely first." }, { status: 400 });
    }

    const baseUrl = process.env.NVIDIA_BASE_URL || DEFAULT_BASE_URL;
    const lightningModel = process.env.LIGHTNING_MODEL || DEFAULT_LIGHTNING;
    const superModel = process.env.SUPER_MODEL || DEFAULT_SUPER;

    await testModel(baseUrl, key, lightningModel);
    await testModel(baseUrl, key, superModel);

    return NextResponse.json({
      ok: true,
      provider: "NVIDIA",
      detail: "Both NVIDIA model endpoints responded successfully: " + lightningModel + " and " + superModel + "."
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unexpected NVIDIA test failure.";
    return NextResponse.json({ ok: false, detail }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
