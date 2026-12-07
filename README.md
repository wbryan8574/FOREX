# FOREX AI

NVIDIA Nemotron 3.5-powered foreign exchange market intelligence.

## Dual-model AI
- Lightning: `nvidia/nemotron-3.5-lightning-30b-a3b` for fast technical triage.
- Super VL: `nvidia/nemotron-3.5-super-vl-120b-a12b` for independent review and deeper reasoning.
- NVIDIA NIM OpenAI-compatible endpoint: `https://integrate.api.nvidia.com/v1`.

## Stack
Next.js dashboard, Python FastAPI backend, NVIDIA NIM, and FX market-data integrations.

## Run
Frontend: `npm install && npm run dev`.
Backend: `pip install -r backend/requirements.txt`, set `NVIDIA_API_KEY`, then `uvicorn backend.main:app --reload --port 8000`.

## Data integrity
The UI must show unavailable values until a market feed is configured. Never present mock prices as live. The analysis endpoint rejects simulated/sample sources and requires timestamped candle evidence. AI confidence is not a calibrated win probability. No automatic live order execution is included.

## Full Forex coverage
“All pairs” means every FX symbol discoverable and supported by the configured provider and subscription, including major, minor and exotic pairs where available. Provider symbol discovery, OHLCV candles, economic calendar and news feeds require credentials and integration. Display provider, coverage and last-update time per symbol.

## Deployment
Deploy Next.js to Vercel and FastAPI separately to a Python-capable host. Store secrets only in server-side environment variables. Never commit API keys.
