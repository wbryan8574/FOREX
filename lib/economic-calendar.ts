export type CalendarEvent = { id:string; date:string; country:string; event:string; currency:string; importance:number; dateSpan:string };
export type CalendarCheck = { configured:boolean; verified:boolean; fetchedAt:string|null; provider:"ShowMyTrades public calendar"; reason:string|null; relevantEvents:CalendarEvent[]; blackout:boolean; blockingEvents:CalendarEvent[] };
const FEED_URL="https://showmytrades.com/api/public/calendar/v1?currency=EUR%2CUSD&impact=high&days=8&format=json";
const CACHE_TTL_MS=60_000;
const MAX_STALE_MS=5*60_000;
type FeedCache={events:CalendarEvent[];fetchedAt:string;fetchedAtMs:number};
let feedCache:FeedCache|null=null;
let feedRequest:Promise<FeedCache>|null=null;
function eventTime(raw:string){const value=String(raw||"");return Date.parse(value);}
function parseFeed(payload:any,now:number):FeedCache{
 const rows=Array.isArray(payload)?payload:payload?.events;
 if(!Array.isArray(rows))throw new Error("Calendar provider returned an unexpected response.");
 const rawClock=payload?.server_time??payload?.serverTime??payload?.now;\n const numericClock=typeof rawClock==="number"||/^\\d{10,13}$/.test(String(rawClock??""))?Number(rawClock):NaN;\n const serverTime=Number.isFinite(numericClock)?(numericClock<1_000_000_000_000?numericClock*1000:numericClock):Date.parse(String(rawClock||""));
 if(!Number.isFinite(serverTime)||Math.abs(now-serverTime)>5*60_000)throw new Error("Calendar provider clock is missing or stale.");
 const events:CalendarEvent[]=rows.map((e:any)=>{
  const currency=String(e.currency||e.country||"").toUpperCase();
  const ts=Number(e.ts);
  const date=String(e.time||e.date||(Number.isFinite(ts)&&ts>0?new Date(ts*1000).toISOString():""));
  return {id:String(e.id||e.event_id||e.title||e.name||"")+"|"+currency+"|"+date,date,country:currency,event:String(e.title||e.name||e.event||""),currency,importance:String(e.impact||"").toLowerCase()==="high"?3:String(e.impact||"").toLowerCase()==="medium"?2:String(e.impact||"").toLowerCase()==="low"?1:0,dateSpan:"0"};
 }).filter(e=>e.event&&["USD","EUR"].includes(e.currency)&&Number.isFinite(eventTime(e.date)));
 if(rows.length>0&&events.length===0)throw new Error("Calendar feed contained no valid USD/EUR events.");
 return {events,fetchedAt:new Date(serverTime).toISOString(),fetchedAtMs:Date.now()};
}
async function loadFeed():Promise<FeedCache>{
 const now=Date.now();
 if(feedCache&&now-feedCache.fetchedAtMs<CACHE_TTL_MS)return feedCache;
 if(feedRequest)return feedRequest;
 feedRequest=(async()=>{
  try{
   const response=await fetch(FEED_URL,{next:{revalidate:60},headers:{"Accept":"application/json","User-Agent":"FOREX-AI-calendar-monitor/1.0"},signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw new Error("Public calendar feed returned HTTP "+response.status+".");
   const current=parseFeed(await response.json(),Date.now());
   feedCache=current;
   return current;
  }catch(error){
   const cached=feedCache;
   if(cached&&Date.now()-cached.fetchedAtMs<=MAX_STALE_MS)return cached;
   throw error;
  }finally{feedRequest=null;}
 })();
 return feedRequest;
}
export async function checkEconomicCalendar(symbol="EUR/USD"):Promise<CalendarCheck>{
 const unavailable=(reason:string):CalendarCheck=>({configured:true,verified:false,fetchedAt:null,provider:"ShowMyTrades public calendar",reason,relevantEvents:[],blackout:true,blockingEvents:[]});
 try{
  const now=Date.now(),feed=await loadFeed();
  const wanted=symbol==="EUR/USD"?["USD","EUR"]:symbol==="XAU/USD"?["USD"]:null;
  if(!wanted)throw new Error("Calendar checks are supported only for EUR/USD and XAU/USD.");
  const relevant=feed.events.filter(e=>wanted.includes(e.currency)&&e.importance===3);
  const blocking=relevant.filter(e=>Math.abs(eventTime(e.date)-now)<=30*60*1000);
  return {configured:true,verified:true,fetchedAt:feed.fetchedAt,provider:"ShowMyTrades public calendar",reason:null,relevantEvents:relevant,blackout:blocking.length>0,blockingEvents:blocking};
 }catch(error){return unavailable(error instanceof Error?error.message:"Public calendar feed request failed.");}
}
