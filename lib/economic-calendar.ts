export type CalendarEvent = { id:string; date:string; country:string; event:string; currency:string; importance:number; dateSpan:string };
export type CalendarCheck = { configured:boolean; verified:boolean; fetchedAt:string|null; provider:"FairEconomy / Forex Factory"; reason:string|null; relevantEvents:CalendarEvent[]; blackout:boolean; blockingEvents:CalendarEvent[] };
const FEED_URL="https://nfs.faireconomy.media/ff_calendar_thisweek.json";
const CACHE_TTL_MS=60_000;
const MAX_STALE_MS=5*60_000;
type FeedCache={events:CalendarEvent[];fetchedAt:string;fetchedAtMs:number};
let feedCache:FeedCache|null=null;
let feedRequest:Promise<FeedCache>|null=null;
function eventTime(raw:string){const value=String(raw||"");return /(?:Z|[+-]\\d\\d:\\d\\d)$/.test(value)?Date.parse(value):NaN;}
function parseFeed(raw:unknown):CalendarEvent[]{
 if(!Array.isArray(raw)||raw.length<1)throw new Error("Calendar feed was empty or returned an unexpected format.");
 const parsed=raw.map((e:any)=>({id:String(e.title||"")+"|"+String(e.country||"")+"|"+String(e.date||""),date:String(e.date||""),country:String(e.country||"").toUpperCase(),event:String(e.title||""),currency:String(e.country||"").toUpperCase(),importance:String(e.impact||"").toLowerCase()==="high"?3:String(e.impact||"").toLowerCase()==="medium"?2:String(e.impact||"").toLowerCase()==="low"?1:0,dateSpan:"0"}))
  .filter((e:CalendarEvent)=>e.event&&["USD","EUR"].includes(e.currency)&&Number.isFinite(eventTime(e.date)));
 if(parsed.length<1)throw new Error("Calendar feed contained no valid USD/EUR events.");
 return parsed;
}
async function loadFeed():Promise<FeedCache>{
 const now=Date.now();
 if(feedCache&&now-feedCache.fetchedAtMs<CACHE_TTL_MS)return feedCache;
 if(feedRequest)return feedRequest;
 feedRequest=(async()=>{
  try{
   const response=await fetch(FEED_URL,{next:{revalidate:60},headers:{"Accept":"application/json","User-Agent":"FOREX-AI-calendar-monitor/1.0"},signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw new Error("Public calendar feed returned HTTP "+response.status+".");
   const events=parseFeed(await response.json());
   const current={events,fetchedAt:new Date().toISOString(),fetchedAtMs:Date.now()};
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
 const unavailable=(reason:string):CalendarCheck=>({configured:true,verified:false,fetchedAt:null,provider:"FairEconomy / Forex Factory",reason,relevantEvents:[],blackout:true,blockingEvents:[]});
 try{
  const now=Date.now(),feed=await loadFeed();
  const recentOrUpcoming=feed.events.filter(e=>eventTime(e.date)>=now-24*60*60*1000&&eventTime(e.date)<=now+8*24*60*60*1000);
  if(recentOrUpcoming.length<1)throw new Error("Calendar feed does not contain current or upcoming events. Feed may be stale.");
  const wanted=symbol==="EUR/USD"?["USD","EUR"]:symbol==="XAU/USD"?["USD"]:null;
  if(!wanted)throw new Error("Calendar checks are supported only for EUR/USD and XAU/USD.");
  const relevant=recentOrUpcoming.filter(e=>wanted.includes(e.currency)&&e.importance===3);
  const blocking=relevant.filter(e=>Math.abs(eventTime(e.date)-now)<=30*60*1000);
  return {configured:true,verified:true,fetchedAt:feed.fetchedAt,provider:"FairEconomy / Forex Factory",reason:null,relevantEvents:relevant,blackout:blocking.length>0,blockingEvents:blocking};
 }catch(error){return unavailable(error instanceof Error?error.message:"Public calendar feed request failed.");}
}
