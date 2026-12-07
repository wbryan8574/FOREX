import { timingSafeEqual } from "node:crypto";

export type Mt5Position = {
  id: string;
  type?: string;
  symbol: string;
  time?: string;
  openPrice?: number;
  currentPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  volume?: number;
  profit?: number;
  swap?: number;
  commission?: number;
  unrealizedProfit?: number;
};

function secureEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function assertMt5Access(request: Request) {
  const expected = process.env.MT5_DASHBOARD_ACCESS_KEY || "";
  const supplied = request.headers.get("x-mt5-access-key") || "";
  if (!expected || expected.length < 24) {
    throw Object.assign(new Error("MT5 dashboard access is not configured. Add MT5_DASHBOARD_ACCESS_KEY in Vercel."), { status: 503 });
  }
  if (!supplied || !secureEqual(expected, supplied)) {
    throw Object.assign(new Error("Enter the MT5 dashboard access key configured in Vercel Settings."), { status: 401 });
  }
}

function config() {
  const token = process.env.METAAPI_TOKEN || "";
  const accountId = process.env.METAAPI_ACCOUNT_ID || "";
  const base = (process.env.METAAPI_BASE_URL || "https://mt-client-api-v1.new-york.agiliumtrade.ai").replace(/\/$/, "");
  let parsed: URL;
  try { parsed = new URL(base); } catch { throw Object.assign(new Error("METAAPI_BASE_URL is not a valid URL."), { status: 503 }); }
  if (parsed.protocol !== "https:" || !parsed.hostname.endsWith(".agiliumtrade.ai")) {
    throw Object.assign(new Error("METAAPI_BASE_URL must be the HTTPS API host shown in your MetaApi API access page."), { status: 503 });
  }
  if (!token || !accountId) {
    throw Object.assign(new Error("MetaApi is not configured. Add METAAPI_TOKEN and METAAPI_ACCOUNT_ID in Vercel."), { status: 503 });
  }
  return { token, accountId, base };
}

async function metaApiGet<T>(path: string): Promise<T> {
  const { token, accountId, base } = config();
  const response = await fetch(`${base}/users/current/accounts/${encodeURIComponent(accountId)}/${path}`, {
    method: "GET",
    headers: { "Accept": "application/json", "auth-token": token },
    cache: "no-store",
    signal: AbortSignal.timeout(12000)
  });
  const payload: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = response.status === 401 ? "MetaApi rejected its token. Check METAAPI_TOKEN." :
      response.status === 404 ? "MetaApi account was not found or is not deployed yet. Check METAAPI_ACCOUNT_ID and account deployment." :
      payload?.message || `MetaApi request failed (HTTP ${response.status}).`;
    throw Object.assign(new Error(message), { status: response.status >= 500 ? 502 : response.status });
  }
  return payload as T;
}

export async function getMt5Snapshot() {
  const [account, positions] = await Promise.all([
    metaApiGet<any>("account-information?refreshTerminalState=true"),
    metaApiGet<any[]>("positions?refreshTerminalState=true")
  ]);
  const safeAccount = {
    broker: account.broker || "Broker not reported",
    server: account.server || "Server not reported",
    currency: account.currency || "—",
    balance: Number(account.balance || 0),
    equity: Number(account.equity || 0),
    margin: Number(account.margin || 0),
    freeMargin: Number(account.freeMargin || 0),
    marginLevel: account.marginLevel == null ? null : Number(account.marginLevel),
    leverage: account.leverage == null ? null : Number(account.leverage),
    type: account.type || "—",
    tradeAllowed: Boolean(account.tradeAllowed)
  };
  const safePositions: Mt5Position[] = (Array.isArray(positions) ? positions : []).map((p: any) => ({
    id: String(p.id || ""),
    type: p.type,
    symbol: String(p.symbol || "Unknown"),
    time: p.time,
    openPrice: Number(p.openPrice || 0),
    currentPrice: Number(p.currentPrice || 0),
    stopLoss: p.stopLoss == null ? 0 : Number(p.stopLoss),
    takeProfit: p.takeProfit == null ? 0 : Number(p.takeProfit),
    volume: Number(p.volume || 0),
    profit: Number(p.profit || 0),
    swap: Number(p.swap || 0),
    commission: Number(p.commission || 0),
    unrealizedProfit: Number(p.unrealizedProfit ?? p.profit ?? 0)
  }));
  const alerts: { severity: "warning" | "critical" | "info"; title: string; detail: string; key: string }[] = [];
  if (safeAccount.marginLevel !== null && safeAccount.marginLevel < 150) {
    alerts.push({ severity: "critical", title: "Low margin level", detail: `Margin level is ${safeAccount.marginLevel.toFixed(1)}%. Review account risk immediately.`, key: "margin-critical" });
  } else if (safeAccount.marginLevel !== null && safeAccount.marginLevel < 300) {
    alerts.push({ severity: "warning", title: "Margin level is falling", detail: `Margin level is ${safeAccount.marginLevel.toFixed(1)}%, below the 300% monitoring threshold.`, key: "margin-warning" });
  }
  for (const position of safePositions) {
    if (!position.stopLoss) alerts.push({ severity: "warning", title: `No stop loss: ${position.symbol}`, detail: `Position ${position.id} has no stop-loss price recorded.`, key: `no-sl-${position.id}` });
    if (position.unrealizedProfit < 0) alerts.push({ severity: "info", title: `Position in floating loss: ${position.symbol}`, detail: `Unrealized P/L: ${position.unrealizedProfit.toFixed(2)} ${safeAccount.currency}.`, key: `loss-${position.id}` });
  }
  return { account: safeAccount, positions: safePositions, alerts, connectedAt: new Date().toISOString(), source: "MetaApi / MetaTrader 5", readOnly: true as const };
}
