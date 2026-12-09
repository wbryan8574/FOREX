export type CalendarEvent = { id:string; date:string; country:string; event:string; currency:string; importance:number; dateSpan:string };
export type CalendarCheck = { configured:boolean; verified:boolean; fetchedAt:string|null; provider:"Trading Economics"; reason:string|null; relevantEvents:CalendarEvent[]; blackout:boolean; blockingEvents:CalendarEvent[] };
const isoDay=(d:Date)=>d.toISOString().slice(0,10);
function eventTime(raw:string){const value=String(raw||"");return /(?:Z|[+-]\d\d:\d\d)$/.test(value)?Date.parse(value):Date.parse(value.replace(" ","T")+"Z");}
export async function checkEconomicCalendar(symbol="EUR/USD"):Promise<CalendarCheck>{
 const key=process.env.TRADING_ECONOMICS_API_KEY?.trim();
 if(!key)return {configured:false,verified:false,fetchedAt:null,provider:"Trading Economics",reason:"TRADING_ECONOMICS_API_KEY is not configured.",relevantEvents:[],blackout:true,blockingEvents:[]};
 const now=new Date(),from=isoDay(new Date(now.getTime()-24*60*60*1000)),to=isoDay(new Date(now.getTime()+3*24*60*60*1000));
 const url=new URL("https://api.tradingeconomics.com/calendar/country/All/"+from+"/"+to);
 url.searchParams.set("c",key);url.searchParams.set("importance","3");url.searchParams.set("f","json");
 try{
  const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error("Calendar provider returned HTTP "+response.status+".");
  const raw:any=await response.json();
  if(!Array.isArray(raw))throw new Error("Calendar provider returned an unexpected response.");
  const wanted=symbol==="EUR/USD"?["USD","EUR"]:["USD"];
  const relevant:CalendarEvent[]=raw.filter((e:any)=>Number(e.Importance)>=3&&wanted.includes(String(e.Currency||"").toUpperCase())).map((e:any)=>({id:String(e.CalendarId||""),date:String(e.Date||""),country:String(e.Country||""),event:String(e.Event||e.Category||"Economic release"),currency:String(e.Currency||"").toUpperCase(),importance:Number(e.Importance),dateSpan:String(e.DateSpan??"0")})).filter((e:CalendarEvent)=>e.id&&Number.isFinite(eventTime(e.date)));
  const blocking=relevant.filter(e=>{
   const time=eventTime(e.date);
   if(e.dateSpan!=="0")return isoDay(new Date(time))===isoDay(now);
   return Math.abs(time-now.getTime())<=30*60*1000;
  });
  return {configured:true,verified:true,fetchedAt:now.toISOString(),provider:"Trading Economics",reason:null,relevantEvents:relevant,blackout:blocking.length>0,blockingEvents:blocking};
 }catch(error){
  return {configured:true,verified:false,fetchedAt:null,provider:"Trading Economics",reason:error instanceof Error?error.message:"Calendar provider request failed.",relevantEvents:[],blackout:true,blockingEvents:[]};
 }
}
