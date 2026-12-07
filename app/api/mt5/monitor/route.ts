import { NextResponse } from "next/server";
import { assertMt5Access, getMt5Snapshot } from "../../../../lib/metaapi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    assertMt5Access(request);
    const snapshot = await getMt5Snapshot();
    return NextResponse.json(snapshot, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch (error) {
    const status = Number((error as any)?.status) || 502;
    return NextResponse.json({ detail: error instanceof Error ? error.message : "MT5 monitoring request failed." }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
