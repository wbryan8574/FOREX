# FOREX AI

NVIDIA Nemotron 3.5-powered foreign exchange market intelligence.

## Dual-model AI
- Lightning: `nvidia/nemotron-3.5-lightning-30b-a3b` for fast technical triage.
- Super VL: `nvidia/nemotron-3.5-super-vl-120b-a12b` for independent review and deeper reasoning.
- NVIDIA NIM OpenAI-compatible endpoint: `https://integrate.api.nvidia.com/v1`.

## Stack
Next.js 15 dashboard and secure Next.js server routes on Vercel. Server routes call Twelve Data for the Forex catalogue and OHLC candles, and NVIDIA NIM for the dual-model review. Provider keys never enter browser code.

## Vercel environment variables
Add these in Project Settings → Environment Variables for Production, Preview and Development:
- `TWELVE_DATA_API_KEY` — required for the provider's available Forex pair catalogue and candle data.
- `NVIDIA_API_KEY` — required for both Nemotron calls.
- `NVIDIA_BASE_URL` — `https://integrate.api.nvidia.com/v1` (already configured).
- `LIGHTNING_MODEL` — `nvidia/nemotron-3.5-lightning-30b-a3b` (already configured).
- `SUPER_MODEL` — `nvidia/nemotron-3.5-super-vl-120b-a12b` (already configured).
- No calendar API key is required. The calendar uses the public FairEconomy-hosted Forex Factory weekly JSON feed (`https://nfs.faireconomy.media/ff_calendar_thisweek.json`). This is an unofficial, rate-limited public feed with no uptime guarantee.

After adding or changing environment variables, redeploy the Vercel project. Never add secrets to GitHub, client-side variables, or chat messages.


## In-app API key entry
Open **Settings → Provider API keys** to enter and test Twelve Data and NVIDIA credentials without visiting Vercel. Keys are held in the browser's `sessionStorage` for the active tab session and sent to the app's server routes over HTTPS in request headers. They are not committed to GitHub, written to Vercel environment variables, or persisted in a server database. Closing the browser session or clearing site data removes them. Do not use this on a shared device. For long-term multi-device storage, add authenticated user accounts and an encrypted secrets vault before enabling server-side persistence.

## Server routes
- `GET /api/health` — server and provider-key status.
- `GET /api/pairs` — all Forex pairs returned for the configured Twelve Data account.
- `GET /api/candles?symbol=EUR/USD&interval=1h&outputsize=250` — timestamped OHLC candles.
- `POST /api/analyze` — derives EMA50/EMA200, RSI14, MACD, ATR14, and 50-candle support/resistance; calls Lightning then Super VL.

## HFM-first approval-based trading policy

The application is being developed around HFM with approval-based execution adapters. HFM has confirmed both MT5 and MT4 custom EA workflows and HTTPS WebRequest for the respective Zero Spread account/platform setups, subject to its stated conditions. MT4 is now the next integration track. No MetaApi dependency is used.

- Maximum planned loss per new trade: 0.5% of current account equity. The analysis API and MT4 approval endpoint cap planned risk at 0.25% of current equity.
- Every new position requires a fresh, explicit user approval.
- After approval, the intended management authority is limited to pre-authorised stop-loss and take-profit rules. The agent must never widen a stop or otherwise increase the approved maximum loss.
- Opening additional positions, changing the approved trade thesis, discretionary exits, or any action outside the pre-authorised protection rules requires another approval.
- A trade proposal must show symbol, side, entry range, stop-loss, take-profit, volume, account-equity basis, estimated cash risk, spread/fees, margin impact, and expiry.
- Approval must be bound to the exact proposal version and expire when the quote is stale or price moves outside the approved entry range.
- Daily loss limits, maximum concurrent positions, exposure limits, duplicate-order protection, an audit log and a kill switch are mandatory before live execution.

### Execution status and safety gate

The approval policy and dashboard are configured, but HFM order execution is **not implemented**. HFM has confirmed custom EAs and native HTTPS WebRequest for MT5 and MT4 Zero Spread accounts in the user's written correspondence, subject to its account agreement and platform restrictions. This confirms broker permission for the described EA workflow, not a ready-made API or a functioning bridge. Do not treat a dashboard approval as an executed order. The MT4 and MT5 diagnostic EAs remain read-only until their HTTPS bridge, approval protocol, demo execution tests and safety controls are implemented and verified.

The free FairEconomy / Forex Factory calendar adapter retrieves high-impact USD/EUR events from its current-week JSON feed. No API key is required. Analysis, approval and MT4 command polling fail closed if the feed is empty, malformed, stale by the available date checks, unavailable, or an event is within 30 minutes before/after its scheduled time. `GET /api/calendar?symbol=EUR/USD` or `?symbol=XAU/USD` exposes feed configuration, verification and event-blackout status. The feed does not publish a reliable last-updated timestamp, so a successful response confirms schema and date-window checks, not guaranteed source freshness. Execution additionally requires `MT4_EXECUTION_ENABLED=true` and `MT4_DEMO_VALIDATED=true`; these gates must not be enabled until a real demo validation is completed. The AI analysis endpoint returns NO TRADE while the calendar is unavailable or a blackout is active. The current HFM account snapshot is manually entered, not synchronised from the broker. No HFM login credentials are collected or stored.

## Safety and data integrity
“All pairs” means all FX symbols discoverable and supported by the configured provider account and subscription, not every pair traded globally. The app does not invent prices or calendar events. The analysis route hard-blocks trade recommendations with NO TRADE when the calendar feed is unavailable, fails validation or a high-impact blackout is active. AI confidence is not a calibrated win probability. No automatic order execution is included.

## Android APK
The repository includes a GitHub Actions workflow at `.github/workflows/android-apk.yml`. It wraps the live FOREX web app in a Capacitor Android shell and builds a debug-installable APK. The app requires an internet connection because it loads the hosted FOREX service.

To build it, open **Actions → Build FOREX Android APK → Run workflow** in GitHub. When the run succeeds, open the run, scroll to **Artifacts**, and download `forex-ai-android-apk`. Extract the ZIP to get `app-debug.apk`, then install it on your Android device. This debug APK is for direct installation/testing, not Play Store release signing.

## HFM WebTrader, mobile app and Windows RTD investigation

A Windows read-only compatibility check is provided in `windows/hfm-rtd-readonly-check.ps1`. It checks whether Microsoft Excel and the FX Blue RTD COM components appear to be installed and registered. It does not sign in, read account data, enable commands, submit orders, or change trades. Run it only after obtaining the RTD installer from HFM's official Premium Trader Tools area. The report contains local software-registration status only; it does not prove that the user's HFM Platform account is compatible.

HFM's published Excel RTD guide describes account/price reads and command support for certain platforms, but also states that stop-loss and take-profit are not supported on its Tradable platform. HFM must confirm whether this restriction applies to the user's HFM Platform account and whether protective stops can be reliably attached and modified. Until then, this remains a compatibility investigation, not an execution bridge. Do not enable RTD command acceptance. No order submission, automated trade management, or live execution is implemented by the Windows check.


FOREX AI is designed to sit alongside the HFM WebTrader browser platform and the HFM mobile app. HFM's public WebTrader documentation says the two HFM platforms synchronise account positions, alerts and trade history. WebTrader is powered by TradingView and can be launched from the HFM Client Area.

- WebTrader / Client Area: https://my.hfm.com/
- WebTrader platform information: https://www.hfm.com/int/en/platforms/web-trader
- HFM mobile app information: https://www.hfm.com/int/en/platforms/mobile-application

The public HFM platform documentation reviewed for this implementation does not document a retail third-party account-data API. Therefore the HFM Workspace does not claim to connect to live account data. It opens the official HFM platforms and accepts a user-entered account snapshot for an AI risk review. Update the snapshot manually from HFM whenever account figures or positions change.

The HFM account review endpoint validates and sanitises user-entered figures, then sends only that snapshot to NVIDIA for informational risk commentary. It does not receive HFM passwords, scrape browser sessions, connect to a broker terminal, or execute trades. For automatic account synchronisation, ask HFM support whether an approved retail API or partner integration is available for your specific HFM entity and account.

## Safety and data integrity

Never share your HFM password, one-time codes, card details or account security information with FOREX AI or in chat. Verify account figures and positions inside HFM before relying on any review. AI output is not a trade instruction, investment recommendation or guarantee of results.


## HFM MT5 execution migration

The implementation plan for the user-approved HFM MT5 Expert Advisor workflow is documented in [`mt5/INTEGRATION_PLAN.md`](mt5/INTEGRATION_PLAN.md). Live execution remains disabled until HFM Kenya confirms the proposed AI-assisted EA workflow is permitted and the EA passes HFM demo-account validation. No MT5 execution bridge is currently deployed.
HFM Trading Department has now confirmed in writing that custom EAs are supported on HFM MT5 Zero Spread accounts and that external HTTPS communication through MT5 WebRequest is permitted after URL whitelisting, subject to the restrictions and conditions in HFM's response. The first read-only EA scaffold is `mt5/FOREX_AI_ReadOnly_Connector.mq5`. It is diagnostic only and does not execute trades. See [`mt5/INTEGRATION_PLAN.md`](mt5/INTEGRATION_PLAN.md) for the staged implementation and safety gates. The HTTPS bridge and order execution are not yet implemented or deployed.


## Google sign-in and MT4 account ownership

The dashboard is being protected with Google sign-in using Neon Managed Better Auth. The MT4 pairing owner is derived exclusively from the verified server-side auth session. Pairing challenges, terminals and audit actors reference the authenticated Neon user UUID in PostgreSQL, and each broker/platform/account identity can be paired to one owner only. Users can view or revoke only terminals owned by their signed-in account. Production Google OAuth requires an application-owned Google OAuth client; Neon's shared Google credentials are limited to development and pre-production.

## HFM MT4 integration

The MT4 counterpart is documented in [mt4/INTEGRATION_PLAN.md](mt4/INTEGRATION_PLAN.md). The read-only MQL4 diagnostic EA is [mt4/FOREX_AI_MT4_ReadOnly_Connector.mq4](mt4/FOREX_AI_MT4_ReadOnly_Connector.mq4). It reports masked account identification, server, balance/equity/margin, open and pending orders, and current chart-symbol contract metadata. It contains no OrderSend, OrderModify, OrderClose or WebRequest calls.

**Authorization status:** HFM Trading Department has now confirmed in writing that custom MQL4 EAs are supported on HFM MT4 Zero Spread accounts, and that external HTTPS communication through MT4 WebRequest is permitted after URL whitelisting. HFM also permits externally generated ideas that the account holder manually approves before execution, subject to its restrictions. The MT4 scaffold is not yet compiled or demo-tested. No MT4 HTTPS bridge or live execution is implemented. See mt4/BRIDGE_SECURITY_DESIGN.md for the next secure integration milestone.


## FOREX AI Desktop for Windows

FOREX AI can be installed as a desktop-style app from Microsoft Edge or Google Chrome. Open the deployed FOREX AI site, choose **Install on PC** in the top bar, and confirm installation. If the browser does not show the install prompt, open its menu and choose **Apps → Install this site as an app** (Edge) or **Install page as app** (Chrome). Windows adds a FOREX AI icon and a Start menu entry, and the app opens in its own window.

Provider API keys entered in **Settings → Provider API keys** are encrypted with AES-256-GCM and stored against the authenticated account in the private Neon database. The encryption key is held only in the server environment as `PROVIDER_CREDENTIALS_ENCRYPTION_KEY`. Saved keys are not returned to the browser; the server retrieves them when provider requests are made. Do not commit provider keys or the encryption key to this repository.
