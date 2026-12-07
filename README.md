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

After adding or changing environment variables, redeploy the Vercel project. Never add secrets to GitHub, client-side variables, or chat messages.


## In-app API key entry
Open **Settings → Provider API keys** to enter and test Twelve Data and NVIDIA credentials without visiting Vercel. Keys are held in the browser's `sessionStorage` for the active tab session and sent to the app's server routes over HTTPS in request headers. They are not committed to GitHub, written to Vercel environment variables, or persisted in a server database. Closing the browser session or clearing site data removes them. Do not use this on a shared device. For long-term multi-device storage, add authenticated user accounts and an encrypted secrets vault before enabling server-side persistence.

## Server routes
- `GET /api/health` — server and provider-key status.
- `GET /api/pairs` — all Forex pairs returned for the configured Twelve Data account.
- `GET /api/candles?symbol=EUR/USD&interval=1h&outputsize=250` — timestamped OHLC candles.
- `POST /api/analyze` — derives EMA50/EMA200, RSI14, MACD, ATR14, and 50-candle support/resistance; calls Lightning then Super VL.

## Safety and data integrity
“All pairs” means all FX symbols discoverable and supported by the configured provider account and subscription, not every pair traded globally. The app does not invent prices or calendar events. The analysis route currently hard-blocks trade recommendations with NO TRADE because a verified economic calendar feed is not yet connected. AI confidence is not a calibrated win probability. No automatic order execution is included.

## Android APK
The repository includes a GitHub Actions workflow at `.github/workflows/android-apk.yml`. It wraps the live FOREX web app in a Capacitor Android shell and builds a debug-installable APK. The app requires an internet connection because it loads the hosted FOREX service.

To build it, open **Actions → Build FOREX Android APK → Run workflow** in GitHub. When the run succeeds, open the run, scroll to **Artifacts**, and download `forex-ai-android-apk`. Extract the ZIP to get `app-debug.apk`, then install it on your Android device. This debug APK is for direct installation/testing, not Play Store release signing.

