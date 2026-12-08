"use client";
import { useCallback, useEffect, useState } from "react";
import { Activity, ArrowLeft, CheckCircle2, Copy, RefreshCw, ShieldCheck, Unplug, Wifi } from "lucide-react";

type Terminal = {
  id:string; terminal_label:string; broker_company:string; server_name:string;
  account_number:string; account_currency:string; last_seen_at:string|null;
  revoked_at:string|null; online:boolean; balance:number|null; equity:number|null;
  free_margin:number|null; margin_level:number|null; positions_json:any;
};

export default function MT4BridgePage(){
 const [terminals,setTerminals]=useState<Terminal[]>([]);
 const [label,setLabel]=useState("HFM MT4 Demo");
 const [pairingCode,setPairingCode]=useState("");
 const [expires,setExpires]=useState(0);
 const [busy,setBusy]=useState("");
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  setBusy("load");setError("");
  try{const r=await fetch("/api/mt4/terminals",{cache:"no-store"});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not load terminals.");setTerminals(d.terminals||[]);}
  catch(e){setError(e instanceof Error?e.message:"Could not load MT4 status.");}
  finally{setBusy("");}
 },[]);
 useEffect(()=>{load();const timer=setInterval(load,15000);return()=>clearInterval(timer);},[load]);
 async function createCode(){
  setBusy("pair");setError("");setNotice("");
  try{const r=await fetch("/api/mt4/pair/start",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({terminalLabel:label})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not create pairing code.");setPairingCode(d.pairingCode);setExpires(d.expiresInSeconds);setNotice("Pairing code created. It can be used once and expires in 10 minutes.");}
  catch(e){setError(e instanceof Error?e.message:"Pairing could not start.");}
  finally{setBusy("");}
 }
 async function revoke(id:string){
  if(!confirm("Revoke this MT4 terminal? Its connection token will stop working and pending instructions will be cancelled."))return;
  setBusy("revoke");setError("");setNotice("");
  try{const r=await fetch("/api/mt4/terminals",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({terminalId:id})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not revoke terminal.");setNotice("MT4 terminal revoked.");await load();}
  catch(e){setError(e instanceof Error?e.message:"Could not revoke terminal.");}
  finally{setBusy("");}
 }
 async function copyCode(){try{await navigator.clipboard.writeText(pairingCode);setNotice("Pairing code copied.");}catch{setError("Clipboard access was blocked. Select and copy the code manually.");}}
 return <main className="app"><section className="main"><header className="topbar"><a href="/" className="link-btn"><ArrowLeft size={16}/> Back to FOREX AI</a><div className="top-actions"><span className="feed-status"><i/> MT4 bridge setup</span></div></header><div className="content">
  <div className="page-heading"><div><div className="eyebrow">— &nbsp; HFM MT4 TERMINAL INTEGRATION</div><h1>MT4 Bridge</h1><p>Pair your HFM MT4 desktop terminal securely. Your broker password stays inside MT4 and is never shared with FOREX AI.</p></div><div className="heading-actions"><button className="button secondary" onClick={load} disabled={busy==="load"}><RefreshCw size={15}/> Refresh status</button></div></div>
  <section className="panel"><div className="panel-head"><div><h3><Wifi size={17}/> Pair an HFM MT4 terminal</h3><p>Create a one-time code for initial pairing or secure token renewal. Normal MT4 restarts reuse the token saved locally and do not need another code.</p></div><ShieldCheck/></div><label>Terminal label<input value={label} maxLength={80} onChange={e=>setLabel(e.target.value)} placeholder="HFM Demo - Main Terminal"/><small style={{display:"block",marginTop:6,opacity:.75}}>A name you choose to identify this MT4 installation, for example “HFM Demo - Main Terminal”. This label is saved when you generate the code. It is not entered in the EA and is not your account number.</small></label><div className="heading-actions" style={{marginTop:14}}><button className="button primary" onClick={createCode} disabled={busy==="pair"||!label.trim()}>{busy==="pair"?"Creating…":"Generate one-time pairing code"}</button></div>{pairingCode&&<div className="result" style={{marginTop:16}}><span>One-time pairing code · valid for 10 minutes · single use</span><b style={{overflowWrap:"anywhere",fontSize:15}}>{pairingCode}</b><button className="button secondary" onClick={copyCode}><Copy size={14}/> Copy code</button></div>}<p className="safe-note"><ShieldCheck size={15}/> Pairing binds your signed-in FOREX AI account to the exact broker, server and account number reported by MT4. The code is single-use. After pairing, MT4 reuses its locally stored terminal token. If that token is lost or revoked, create a fresh code to renew the same terminal securely.</p></section>
  <section className="panel"><div className="panel-head"><div><h3><Activity size={17}/> Paired terminals</h3><p>Connection status is based on the most recent MT4 heartbeat.</p></div><span>{terminals.length} terminal(s)</span></div>{terminals.length===0?<div className="empty-state"><Unplug/><b>No MT4 terminals paired</b><p>Generate a pairing code above and complete the setup in the desktop MT4 terminal.</p></div>:terminals.map(t=><div key={t.id} className="credential-card"><div className="credential-title"><div><b>{t.terminal_label}</b><small>{t.broker_company} · {t.server_name} · Account •••{String(t.account_number).slice(-3)}</small></div><span className={t.online?"credential-ok":"credential-state"}>{t.revoked_at?"Revoked":t.online?"Connected":"Offline"}</span></div><div className="mt5-metrics"><div className="metric"><span>Balance</span><b>{t.balance==null?"—":Number(t.balance).toFixed(2)+" "+t.account_currency}</b></div><div className="metric"><span>Equity</span><b>{t.equity==null?"—":Number(t.equity).toFixed(2)+" "+t.account_currency}</b></div><div className="metric"><span>Free margin</span><b>{t.free_margin==null?"—":Number(t.free_margin).toFixed(2)+" "+t.account_currency}</b></div><div className="metric"><span>Open positions / orders</span><b>{Array.isArray(t.positions_json)?t.positions_json.length:0}</b></div></div><p className="safe-note">Last heartbeat: {t.last_seen_at?new Date(t.last_seen_at).toLocaleString():"Never"}</p>{!t.revoked_at&&<button className="button secondary" onClick={()=>revoke(t.id)} disabled={busy==="revoke"}><Unplug size={14}/> Revoke terminal</button>}</div>)}</section>
  <section className="panel"><div className="panel-head"><div><h3>Approved execution controls</h3><p>Trade execution is deliberately locked until the safety prerequisites are met.</p></div><ShieldCheck/></div><div className="notice"><ShieldCheck/><div><b>Execution is fail-closed</b><p>The EA supports polling and execution of explicitly approved instructions, but the server rejects new instructions until a verified economic-calendar feed is configured and the demo-validation gate is enabled. The EA also starts with EnableExecution=false and AllowLiveAccountExecution=false.</p></div><strong>LOCKED</strong></div><div className="metric"><span>Risk ceiling</span><b>0.5% of current equity per trade</b></div><div className="metric"><span>New positions</span><b>Require explicit dashboard approval</b></div><div className="metric"><span>Broker credentials</span><b>Never sent to FOREX AI</b></div><div className="metric"><span>Duplicate orders</span><b>Command IDs + MT4 ticket comment checks</b></div><p className="warning">Use an HFM demo account first. AI output is not a verified trading signal, and the economic calendar is currently unavailable. No real-money execution should be enabled.</p></section>
  <section className="panel"><div className="panel-head"><div><h3>Install the MT4 Expert Advisor</h3><p>Use the Windows HFM MT4 desktop terminal, not the mobile app.</p></div><Activity/></div><ol><li>Download <a href="https://github.com/wbryan8574/FOREX/blob/main/mt4/FOREX_AI_MT4_Bridge.mq4" target="_blank" rel="noreferrer">FOREX_AI_MT4_Bridge.mq4</a> from the repository.</li><li>In MT4, open File → Open Data Folder → MQL4 → Experts and copy the file there.</li><li>Open MetaEditor, compile the EA, then return to MT4 and refresh Navigator → Expert Advisors.</li><li>Open Tools → Options → Expert Advisors and enable WebRequest for this URL: <b>https://forex-ai-w-bryan-8574-2.vercel.app</b>.</li><li>Attach FOREX AI MT4 Bridge to a demo chart. Keep EnableExecution and AllowLiveAccountExecution disabled.</li><li>In the dashboard, first enter a Terminal label and generate the one-time code. In the EA Inputs, paste that code into <b>PairingCode</b>. The label is already saved by the dashboard, so you do not need to enter it again in MT4. Click OK, then clear the PairingCode input after successful pairing.</li></ol><p className="safe-note">The dashboard Terminal label is attached to the pairing challenge and appears on the paired-terminal card. The EA stores its revocable terminal token in the local MT4 MQL4/Files folder and reuses it after MT4 restarts. If the server rejects that token, the EA can renew it with a fresh one-time code for the same account. Terminal status refreshes automatically every 15 seconds. It does not read or transmit your HFM trading password. WebRequest does not work in the MT4 Strategy Tester.</p></section>
  {error&&<div className="notice"><Unplug/><div><b>Action failed</b><p>{error}</p></div></div>}{notice&&<div className="notice"><CheckCircle2/><div><b>{notice}</b></div></div>}
  <footer><span>FOREX AI · MT4 native HTTPS bridge · No MetaAPI</span><span>Demo validation required before live execution</span></footer>
 </div></section></main>;
}
