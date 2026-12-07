import os
from typing import Any
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from openai import OpenAI
from pydantic import BaseModel, Field

app = FastAPI(title="FOREX AI API", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:3000").split(","), allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
LIGHTNING = "nvidia/nemotron-3.5-lightning-30b-a3b"
SUPER_VL = "nvidia/nemotron-3.5-super-vl-120b-a12b"
BASE_URL = "https://integrate.api.nvidia.com/v1"

class CandleEvidence(BaseModel):
    timeframe: str
    close: float
    ema50: float | None = None
    ema200: float | None = None
    rsi14: float | None = None
    macd: float | None = None
    atr14: float | None = None
    support: float | None = None
    resistance: float | None = None

class AnalysisRequest(BaseModel):
    symbol: str
    candles: list[CandleEvidence] = Field(default_factory=list)
    news: list[str] = Field(default_factory=list)
    high_impact_event_within_60m: bool = False
    data_source: str
    as_of: str
    risk_percent: float = Field(default=1.0, ge=0.1, le=2.0)

def get_client():
    key = os.getenv("NVIDIA_API_KEY")
    if not key:
        raise HTTPException(status_code=503, detail="NVIDIA_API_KEY is not configured.")
    return OpenAI(api_key=key, base_url=BASE_URL)

def complete(api: OpenAI, model: str, system: str, payload: dict[str, Any]) -> str:
    response = api.chat.completions.create(model=model, messages=[{"role":"system","content":system},{"role":"user","content":str(payload)}], temperature=0.15, max_tokens=1800)
    return response.choices[0].message.content or ""

@app.get("/health")
def health():
    return {"status":"ok","provider":"NVIDIA NIM","models":{"scanner":LIGHTNING,"reviewer":SUPER_VL},"market_data":"not_configured"}

@app.post("/api/analyze")
def analyze(req: AnalysisRequest):
    if not req.candles:
        raise HTTPException(status_code=422, detail="Real timestamped candle evidence is required.")
    if req.data_source.lower().startswith(("demo","simulated","sample")):
        raise HTTPException(status_code=422, detail="Simulated data cannot generate a live signal.")
    api = get_client()
    evidence = req.model_dump()
    scan = complete(api, LIGHTNING, "You are the fast FX technical triage model. Use only supplied evidence. Never invent prices, indicators, events or probabilities. Return JSON with preliminary_bias (BUY/SELL/NO TRADE), technical_alignment, missing_evidence, conflicts and reasons. Use NO TRADE when evidence is insufficient. This is not a final signal.", evidence)
    review = complete(api, SUPER_VL, "You are the independent senior FX reviewer. Review the supplied evidence and scanner assessment. Return valid JSON with bias (BUY/SELL/NO TRADE), grade (A+/A/B/C/NO SETUP), confidence (0-100, not calibrated probability), rationale, risks (array), entry_zone, stop_loss, take_profit and risk_reward. Use NO TRADE when a high-impact event is within 60 minutes, timestamps or source are unclear, timeframes conflict or risk levels are unjustified. Never imply certainty.", {"evidence":evidence,"lightning_assessment":scan})
    return {"symbol":req.symbol,"scanner_model":LIGHTNING,"reviewer_model":SUPER_VL,"scanner_assessment":scan,"review":review,"data_source":req.data_source,"as_of":req.as_of,"disclaimer":"Decision support only. No guaranteed outcome. Verify all levels."}


# Twelve Data reference catalog: returns all Forex pairs available to the configured account.
import httpx

TWELVE_DATA_URL = "https://api.twelvedata.com"

@app.get("/api/pairs")
def list_forex_pairs():
    key = os.getenv("TWELVE_DATA_API_KEY")
    if not key:
        raise HTTPException(status_code=503, detail="TWELVE_DATA_API_KEY is not configured; full pair discovery is unavailable.")
    try:
        response = httpx.get(f"{TWELVE_DATA_URL}/forex_pairs", params={"apikey": key, "format": "JSON"}, timeout=25.0)
        response.raise_for_status()
        payload = response.json()
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Forex pair provider request failed: {exc}") from exc
    if isinstance(payload, dict) and payload.get("status") == "error":
        raise HTTPException(status_code=502, detail=payload.get("message", "Forex pair provider returned an error."))
    data = payload.get("data", []) if isinstance(payload, dict) else []
    pairs = [{"symbol": item.get("symbol"), "group": item.get("currency_group"), "base": item.get("currency_base"), "quote": item.get("currency_quote")} for item in data if item.get("symbol")]
    return {"provider": "Twelve Data", "count": len(pairs), "as_of": payload.get("meta", {}).get("last_updated") if isinstance(payload, dict) else None, "pairs": pairs}

@app.get("/api/candles")
def get_candles(symbol: str, interval: str = "1h", outputsize: int = 250):
    key = os.getenv("TWELVE_DATA_API_KEY")
    if not key:
        raise HTTPException(status_code=503, detail="TWELVE_DATA_API_KEY is not configured.")
    if interval not in {"15min", "1h", "4h", "1day"}:
        raise HTTPException(status_code=400, detail="Supported intervals: 15min, 1h, 4h, 1day.")
    outputsize = max(50, min(outputsize, 5000))
    try:
        response = httpx.get(f"{TWELVE_DATA_URL}/time_series", params={"symbol": symbol, "interval": interval, "outputsize": outputsize, "apikey": key, "format": "JSON"}, timeout=30.0)
        response.raise_for_status()
        payload = response.json()
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Market data request failed: {exc}") from exc
    if payload.get("status") == "error":
        raise HTTPException(status_code=502, detail=payload.get("message", "Market data provider returned an error."))
    values = payload.get("values", [])
    return {"symbol": symbol, "interval": interval, "provider": "Twelve Data", "meta": payload.get("meta", {}), "values": values, "as_of": values[0].get("datetime") if values else None}
