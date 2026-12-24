import {useEffect,useRef,useState} from 'react';
import {canManage,canPlay,type Campaign} from '../shared/model';
import {effects,type Entry,type GalaxyView} from '../shared/autonomy';
type Data={state:GalaxyView|null;history:Entry[];configured:boolean;enabled:boolean};
type Props={c:Campaign;lang:'nl'|'en';refreshKey:number;api:<T>(path:string,method?:string,body?:unknown)=>Promise<T>;reload:()=>Promise<void>};
export function Autonomy({c,lang,refreshKey,api,reload}:Props){
 const t=(nl:string,en:string)=>lang==='nl'?nl:en,gm=canManage(c.role),base='/campaigns/'+c.id,path=base+'/autonomy';
 const [data,set]=useState<Data|null>(null),[busy,lock]=useState(false),[err,error]=useState(''),[hours,period]=useState(24),[clock,time]=useState(Date.now()),[older,append]=useState<Entry[]>([]),[last,end]=useState(false);
 const seq=useRef(0);
 async function load(){const key=++seq.current;try{const d=await api<Data>(path);if(key===seq.current)set(d);}catch(e){if(key===seq.current)error(String(e));}}
 useEffect(()=>{void load();const timer=setInterval(()=>void load(),30000);return()=>{seq.current++;clearInterval(timer);};},[refreshKey,path]);
 useEffect(()=>{const timer=setInterval(()=>time(Date.now()),1000);return()=>clearInterval(timer);},[]);
 async function act(body:object,mode=false){lock(true);error('');try{await api(mode?base+'/player-mode':path,mode?'PUT':'POST',body);if(mode)await reload();}catch(e){error(String(e));}finally{await load();lock(false);}}
 const s=data?.state,history=[...new Map([...(data?.history??[]),...older].map(x=>[x.day,x])).values()];
 useEffect(()=>{if(s){period(s.hours);}},[s?.hours,s?.ai]);
 const left=Math.max(0,Math.ceil(((s?.due?s.due-clock:s?.remaining)??0)/1000));
 const duration=[Math.floor(left/3600),Math.floor(left/60)%60,left%60].map(n=>String(n).padStart(2,'0')).join(':');
 return <><div className="page-heading"><h2>{t('Wereldsimulatie','World simulation')}</h2>{(data?.enabled||c.playerMode)&&(gm||c.playerMode)&&<button className="outline" disabled={busy} onClick={()=>void act({enabled:!c.playerMode},true)}>{c.playerMode?t('Terug naar GM','Restore GM'):t('Meespelen als speler','Enter player mode')}</button>}</div>
 {err&&<p role="alert" className="feedback error">{err}</p>}
 {!data?<p>…</p>:!data.enabled?<section className="panel"><h2>{t('Manual mode','Manual mode')}</h2><p>{t('Kies Automatic onder Spelmodus & uitnodigingen.','Choose Automatic under Game mode & invites.')}</p></section>:!s?<section className="panel form-panel"><h2>{t('Start een levende campagne','Start a living campaign')}</h2><p>{t('Elke ronde komt er een dilemma. De meeste stemmen bepalen de missie en de gevolgen. Bij gelijkspel loot de server onder de koplopers. Zonder stemmen kiest de server willekeurig.','Each round opens a dilemma. The leading option determines the mission and effects. Ties are drawn among leaders. No votes means a random outcome.')}</p>
 {gm?<form onSubmit={e=>{e.preventDefault();void act({action:'start',hours,ai:true});}}><label>{t('Uren per ronde','Hours per round')}<input type="number" min={1} max={168} step={1} required value={hours} onChange={e=>period(Number(e.target.value))}/></label>
 <p>{t('Ollama gebruikt gepubliceerde verslagen en eerdere uitslagen.','Ollama uses published reports and previous results.')}</p>
 {!data.configured&&<small>{t('Ollama staat uit. Lokale scenario’s zijn beschikbaar.','Ollama is off. Built-in scenarios are available.')}</small>}
 <button className="primary" disabled={busy}>{t('Start eerste stemming','Start first vote')}</button></form>:<p>{t('Laat de GM de eerste ronde starten.','Ask the GM to start the first round.')}</p>}</section>:<>
 <section className="hero"><div className="eyebrow">{t('Galactische dag','Galactic day')} {s.day} · {s.source==='ollama'?'Ollama':t('Spelregels','Rules')}</div><h2>{s.title}</h2><p>{s.story}</p><div className="hero-meta"><span>{t('Welvaart','Prosperity')} {s.prosperity}/100</span><span>{t('Vertrouwen','Trust')} {s.trust}/100</span><span>{s.marketName}</span><span>{s.factionName}</span></div></section>
 <section className="panel"><div className="panel-heading"><h2>{s.due?left?duration:t('Uitslag wordt verwerkt','Resolving'):t('Gepauzeerd','Paused')}</h2><span className="tag">{s.total} {t('stemmen','votes')}</span></div>
 {s.choices.map((choice,i)=>{const a=effects[i];return <button key={i} style={{width:'100%',marginBottom:10,whiteSpace:'normal',textAlign:'left'}} className={s.mine===i?'primary':'outline'} aria-pressed={s.mine===i} disabled={busy||!canPlay(c.role)||!s.due||!left} onClick={()=>void act({action:'vote',day:s.day,source:s.source,choice:i})}>{s.mine===i?'✓ ':''}{choice}<br/>{[a.wealth?t('Welvaart ','Prosperity ')+a.wealth:'',a.trust?t('Vertrouwen +','Trust +')+a.trust:'',s.marketName&&a.stock?t('Voorraad ','Stock ')+a.stock:'',s.factionName&&a.rep?t('Reputatie +','Reputation +')+a.rep:''].filter(Boolean).join(' · ')}</button>})}
 <p className="muted">{t('Eén stem per account. Je kunt je keuze aanpassen tot de deadline.','One vote per account. Change your vote until the deadline.')}</p>
 {gm&&<button className="outline" disabled={busy||!!s.due&&!left} onClick={()=>void act({action:s.due?'pause':'resume',day:s.day})}>{s.due?t('Pauzeren','Pause'):t('Hervatten','Resume')}</button>}
 {gm&&<details><summary>{t('Instellingen voor volgende rondes','Settings for future rounds')}</summary><form onSubmit={e=>{e.preventDefault();void act({action:'settings',day:s.day,hours,ai:true});}}><label>{t('Uren per ronde','Hours per round')}<input type="number" min={1} max={168} required value={hours} onChange={e=>period(Number(e.target.value))}/></label><button className="outline" disabled={busy||hours===s.hours}>{t('Opslaan','Save')}</button></form></details>}</section>
 <section className="panel"><h2>{t('Galactisch nieuws','Galactic news')}</h2>{!history.length&&<p>{t('De eerste uitslag verschijnt hier.','The first result will appear here.')}</p>}
 {history.map(h=><article className="history-card" key={h.day}><small>{t('Dag','Day')} {h.day} · {new Date(h.at).toLocaleString(lang)} · {h.reason==='vote'?t('Stemming','Vote'):h.reason==='tie'?t('Gelijkspel','Tie'):t('Geen stemmen','No votes')}</small><h3>{h.title}</h3><strong>{h.choices[h.result]}</strong><p>{h.effects}</p><details><summary>{t('Uitslag','Results')}</summary><p>{h.story}</p>{h.choices.map((a,i)=><p key={i}>{h.counts[i]} × {a}</p>)}</details></article>)}
 {!last&&history.length>=25&&<button className="outline" disabled={busy} onClick={async()=>{lock(true);try{const d=await api<Data>(path+'?before='+history.at(-1)!.day);append([...older,...d.history]);end(d.history.length<25);}catch(e){error(String(e));}finally{lock(false);}}}>{t('Eerder nieuws','Older news')}</button>}</section></>}</>;
}
