import { providerKey } from "../../../lib/provider-keys";
import { checkEconomicCalendar } from "@/lib/economic-calendar";
import { NextRequest,NextResponse } from "next/server";
export const runtime="nodejs";
type Candle={datetime?:string;open:string|number;high:string|number;low:string|number;close:string|number};
const num=(v:any)=>Number(v);
function ema(values:number[],period:number){if(values.length<period)return null;const k=2/(period+1);let e=values.slice(0,period).reduce((a,b)=>a+b,0)/period;for(const v of values.slice(period))e=v*k+e*(1-k);return e;}
function indicators(input:Candle[]){
 const rows=[...input].reverse().filter(c=>[c.open,c.high,c.low,c.close].every(v=>Number.isFinite(num(v))));
 const close=rows.map(c=>num(c.close)), high=rows.map(c=>num(c.high)), low=rows.map(c=>num(c.low));
 if(rows.length<210) throw new Error("At least 210 valid OHLC candles are required for EMA200 and the indicator set.");
 const gains:number[]=[],losses:number[]=[];
 for(let i=1;i<close.length;i++){const d=close[i]-close[i-1];gains.push(Math.max(0,d));losses.push(Math.max(0,-d));}
 const avgG=gains.slice(-14).reduce((a,b)=>a+b,0)/14,avgL=losses.slice(-14).reduce((a,b)=>a+b,0)/14;
 const rsi=avgL===0?100:100-100/(1+avgG/avgL);
 const ema12=ema(close,12)!,ema26=ema(close,26)!;
 const macdSeries:number[]=[];
 for(let i=25;i<close.length;i++)macdSeries.push(ema(close.slice(0,i+1),12)!-ema(close.slice(0,i+1),26)!);
 const tr:number[]=[];
 for(let i=1;i<rows.length;i++)tr.push(Math.max(high[i]-low[i],Math.abs(high[i]-close[i-1]),Math.abs(low[i]-close[i-1])));
 const atr=tr.slice(-14).reduce((a,b)=>a+b,0)/Math.min(14,tr.slice(-14).length);
 const recentHigh=high.slice(-50),recentLow=low.slice(-50);
 return {latest_close:close.at(-1),ema50:ema(close,50),ema200:ema(close,200),rsi14:rsi,macd:ema12-ema26,macd_signal:ema(macdSeries,9),atr14:atr,support:Math.min(...recentLow),resistance:Math.max(...recentHigh),candle_count:rows.length,last_candle_time:rows.at(-1)?.datetime};
}
async function askNvidia(model:string,system:string,payload:any,key:string){
 const response=await fetch((process.env.NVIDIA_BASE_URL||"https://integrate.api.nvidia.com/v1")+"/chat/completions",{
  method:"POST",headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},
  body:JSON.stringify({model,messages:[{role:"system",content:system},{role:"user",content:JSON.stringify(payload)}],temperature:0.15,max_tokens:1800,stream:false})
 });
 const body:any=await response.json();
 if(!response.ok) throw new Error(body?.error?.message||body?.message||"NVIDIA model request failed ("+response.status+").");
 return body?.choices?.[0]?.message?.content || "";
}
export async function POST(request:NextRequest){
 const nvidiaKey = await providerKey(request, "nvidia");
 if(!nvidiaKey)return NextResponse.json({detail:"Enter and save your NVIDIA API key in Settings → API Keys, or configure NVIDIA_API_KEY in Vercel."},{status:503});
 try{
  const body:any=await request.json();
  if(typeof body.symbol!=="string"||!Array.isArray(body.candles)||body.candles.length<210)return NextResponse.json({detail:"Select a pair and provide at least 210 real OHLC candles before analysis."},{status:422});
  if(body.data_source!=="Twelve Data")return NextResponse.json({detail:"Analysis accepts verified Twelve Data candles only."},{status:422});
  if(!["EUR/USD","XAU/USD"].includes(body.symbol))return NextResponse.json({detail:"Automatic analysis is currently limited to EUR/USD and XAU/USD."},{status:422});
  if(!body.quote||body.quote.symbol!==body.symbol||!Number.isFinite(Number(body.quote.price))||Number(body.quote.price)<=0)return NextResponse.json({detail:"A valid live Twelve Data quote for the selected instrument is required."},{status:422});
  const latestCandleMs=Date.parse(String(body.candles[0]?.datetime||body.as_of||""));
  if(!Number.isFinite(latestCandleMs)||latestCandleMs>Date.now()+5*60*1000||Date.now()-latestCandleMs>4*60*60*1000)return NextResponse.json({detail:"Latest candle is missing, in the future, or older than four hours. No analysis will be generated from stale market data."},{status:422});
  const metrics=indicators(body.candles);
  const calendar=await checkEconomicCalendar(body.symbol);
  const evidence={symbol:body.symbol,timeframe:body.timeframe||"unspecified",source:"Twelve Data",as_of:metrics.last_candle_time,live_quote:{price:Number(body.quote.price),as_of:body.quote.as_of||null},indicators:metrics,risk_percent:Math.min(0.25,Math.max(.1,Number(body.risk_percent)||0.25)),approval_required_for_new_trade:true,calendar_status:calendar.verified?(calendar.blackout?"HIGH_IMPACT_EVENT_BLACKOUT":"VERIFIED_CLEAR"):"UNVERIFIED",calendar_events:calendar.relevantEvents};
  const lightning=await askNvidia(process.env.LIGHTNING_MODEL||"nvidia/nemotron-3.5-lightning-30b-a3b","You are a fast FX technical triage model. Use only supplied OHLC-derived indicators. Do not invent prices, news, events or probabilities. Return concise JSON with preliminary_bias (BUY/SELL/NO TRADE), technical_alignment, missing_evidence, conflicts and reasons. Never call confidence a win probability.",evidence,nvidiaKey);
  const superReview=await askNvidia(process.env.SUPER_MODEL||"nvidia/nemotron-3.5-super-vl-120b-a12b","You are an independent senior FX risk reviewer. Challenge the first model. Use only supplied evidence. The maximum permitted account risk is 0.25% of equity. Return concise JSON with bias (BUY/SELL/NO TRADE), grade, confidence (not win probability), rationale, risks, entry_zone, stop_loss, take_profit and risk_reward. If the calendar is unverified, or if a high-impact USD/EUR event is within its blackout window, the final decision must be NO TRADE. Otherwise use the supplied calendar and technical evidence; never fabricate an event. Never imply certainty. Never suggest increasing risk or widening a stop in a way that increases the approved maximum loss.",{evidence,lightning_assessment:lightning},nvidiaKey);
  const reviewedBias=superReview.match(/"bias"\\s*:\\s*"(BUY|SELL|NO TRADE)"/i)?.[1]?.toUpperCase()||"NO TRADE";
  const decision=!calendar.verified||calendar.blackout?"NO TRADE":reviewedBias;
  const riskGate=!calendar.verified?(calendar.reason||"Economic calendar is unverified. Trading remains locked."):calendar.blackout?"High-impact event blackout is active. No trade proposal can proceed.":decision==="NO TRADE"?"Independent AI review did not confirm a trade.":"Calendar clear; this is an analysis candidate only and still requires explicit dashboard approval.";
  return NextResponse.json({symbol:body.symbol,scanner_model:process.env.LIGHTNING_MODEL||"nvidia/nemotron-3.5-lightning-30b-a3b",reviewer_model:process.env.SUPER_MODEL||"nvidia/nemotron-3.5-super-vl-120b-a12b",indicators:metrics,scanner_assessment:lightning,review:superReview,decision,analysis_status:calendar.verified&&!calendar.blackout?"ANALYSED_CANDIDATE":"ANALYSED_NOT_TRADABLE",calendar_status:!calendar.verified?"UNVERIFIED":calendar.blackout?"BLACKOUT":"VERIFIED_CLEAR",calendar_events:calendar.relevantEvents,calendar_fetched_at:calendar.fetchedAt,risk_gate:riskGate,data_source:"Twelve Data",as_of:metrics.last_candle_time,disclaimer:"AI output is decision support, not a guaranteed result or calibrated win probability. Every new trade still requires explicit approval."});
 }catch(error){return NextResponse.json({detail:error instanceof Error?error.message:"Analysis request failed."},{status:502});}
}