import {useEffect,useRef,useState} from 'react';
import {holdingKinds,holdings,upkeep,upgradeCost,type HoldingKind,type HoldingsView} from '../shared/property';
import type {Campaign} from '../shared/model';
import type {Api,Lang} from './story';
export function Property({campaign,api,lang,refreshKey,report}:{campaign:Campaign;api:Api;lang:Lang;refreshKey:number;report:(e:unknown)=>void}){
 const t=(nl:string,en:string)=>lang==='nl'?nl:en,path='/campaigns/'+campaign.id+'/property';
 const labels={estate:t('Vastgoed','Estate'),colony:t('Kolonie','Colony'),station:t('Ruimtestation','Station')};
 const [data,setData]=useState<HoldingsView|null>(null),[selection,select]=useState(''),[kind,setKind]=useState<HoldingKind>('estate'),[owner,setOwner]=useState(''),[site,setSite]=useState(''),[name,setName]=useState(''),[workers,setWorkers]=useState(0),[qty,setQty]=useState(1),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const seq=useRef(0);async function load(){const n=++seq.current,d=await api<HoldingsView>(path);if(n===seq.current){setData(d);select(old=>d.holdings.some(h=>h.id===old)?old:d.holdings[0]?.id??'');}}
 useEffect(()=>{void load().catch(report);return()=>{seq.current++;};},[path,refreshKey]);
 const h=data?.holdings.find(x=>x.id===selection),s=h?.state,spec=h?holdings[h.kind]:null;
 useEffect(()=>{setWorkers(s?.workers??0);},[selection,s?.workers]);
 const places=data?.locations.filter(l=>(holdings[kind].sites as readonly string[]).includes(l.kind))??[];
 const available=data?.accounts.find(a=>a.id===owner);
 async function send(url:string,body:Record<string,unknown>){if(busy)return;setBusy(true);setNotice('');try{await api(url,'POST',body);await load();setNotice(t('Wijziging opgeslagen','Operation completed'));}catch(e){report(e);void load().catch(report);}finally{setBusy(false);}}
 const act=(action:string,extra:Record<string,unknown>={})=>h&&void send(path+'/'+h.id,{action,revision:h.revision,...extra});
 const enabled=!!h?.canManage&&!busy,operate=enabled&&!!h?.site;
 return <><section className="hero"><h1>{t('Ruimtestations, kolonies & vastgoed','Galactic Stations, Colonies & Property')}</h1><p>{t('Bouw een thuisbasis voor je crew. Beheer personeel, onderhoud, bewoners en dagelijkse productie.','Build a home base for your crew. Manage staff, maintenance, settlement population and daily production.')}</p></section>
 {!data?<p>{t('Laden…','Loading…')}</p>:<>
 {data.automaticPaused&&<p className="feedback error">{t('Automatische modus is gepauzeerd.','Automatic campaign mode is paused.')}</p>}
 {notice&&<p className="feedback success">{notice}</p>}
 <section className="panel"><div className="panel-heading"><h2>{t('Bezittingen','Holdings')}</h2><small>{data.day} UTC</small></div>
 {!data.holdings.length?<p>{t('Nog geen bezittingen.','No holdings yet.')}</p>:<div className="story-grid">{data.holdings.map(x=><button type="button" className="outline" aria-pressed={x.id===selection} key={x.id} onClick={()=>select(x.id)}>{x.name} · {labels[x.kind]} · {x.archived?t('Gearchiveerd','Archived'):'Lv '+x.state.level}</button>)}</div>}
 </section>
 {h&&s&&spec&&<section className="panel"><div className="panel-heading"><h2>{h.name}</h2><span className="tag">{labels[h.kind]} · Lv {s.level}</span></div><p>{h.site??t('Locatie onbeschikbaar','Location unavailable')} · {h.ownerRef==='treasury'?t('Campagnekas','Campaign treasury'):data.accounts.find(a=>a.id===h.ownerRef)?.name??t('Personage','Character')}</p>
 <div className="stats">{[[t('Conditie','Condition'),s.condition+'%'],[t('Personeel','Staff'),s.workers+'/'+s.level*5],[t('Bewoners','Residents'),s.population],[t('Voorraad','Stock'),s.stock+' / 1000'],[t('Onderhoud per dag','Daily upkeep'),upkeep(s)+' cr'],[t('Laatste cyclus','Last cycle'),s.lastCycle??'—']].map(([label,value])=><div className="stat" key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
 {!h.archived&&<><p>{t('Dagelijkse bruto-opbrengst','Daily gross income')}: {s.workers*spec.income} cr · {t('Verkoopprijs','Sale price')}: {spec.sale} cr / {spec.resource}</p>
 <div className="fields-grid"><label>{t('Personeelsdoel','Staff target')}<input type="number" min={0} max={s.level*5} value={workers} onChange={e=>setWorkers(Number(e.target.value))}/></label><div><button className="outline" disabled={!operate||workers<0||workers>s.level*5||workers===s.workers||!Number.isInteger(workers)} onClick={()=>act('staff',{workers})}>{t('Personeel aanpassen','Set staff')} · {100*Math.max(0,workers-s.workers)} cr</button></div><label>{t('Verkoophoeveelheid','Sale quantity')}<input type="number" min={1} max={40} value={qty} onChange={e=>setQty(Number(e.target.value))}/></label><div><button className="outline" disabled={!operate||qty<1||qty>s.stock||qty+(s.saleDay===data.day?s.sold:0)>40||!Number.isInteger(qty)} onClick={()=>act('sell',{quantity:qty})}>{t('Verkopen','Sell')} · {qty*spec.sale} cr</button></div></div>
 <div className="hero-meta"><button className="primary" disabled={!operate||s.lastCycle===data.day} onClick={()=>act('cycle')}>{t('Dagcyclus uitvoeren','Run daily cycle')}</button><button className="outline" disabled={!operate||s.level>=5} onClick={()=>act('upgrade')}>{t('Upgraden','Upgrade')} · {upgradeCost(h.kind,s.level)} cr</button><button className="outline" disabled={!operate||s.condition===100} onClick={()=>act('maintain')}>{t('Repareren','Repair')} · {20*(100-s.condition)} cr</button><button className="outline" disabled={!enabled||(!operate&&!h.automation)} onClick={()=>act('automation',{enabled:!h.automation})}>{h.automation?t('Dagautomatisering uitzetten','Disable daily automation'):t('Dagautomatisering aanzetten','Enable daily automation')}</button><button className="outline" disabled={!enabled} onClick={()=>{if(confirm(t('Definitief archiveren? Voorraad verdwijnt.','Permanently archive? Stock will be lost.')))act('liquidate');}}>{t('Liquideren','Liquidate')} · {Math.floor(spec.cost*.4)} cr</button></div></>}
 <h3>{t('Activiteitenlogboek','Activity log')}</h3>{s.log.map((line,i)=><p key={i} className="muted">{line}</p>)}</section>}
 {data.canBuild&&<section className="panel"><h2>{t('Nieuwe bezitting bouwen','Construct a holding')}</h2><p>{t('Maak indien nodig eerst een zichtbare locatie op de Galaxykaart.','Create a visible location on the Galaxy map first if needed.')}</p><form onSubmit={e=>{e.preventDefault();void send(path,{id:crypto.randomUUID(),name,kind,owner,site});}}><div className="fields-grid">
 <label>{t('Naam','Name')}<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
 <label>{t('Type','Type')}<select value={kind} onChange={e=>{setKind(e.target.value as HoldingKind);setSite('');}}>{holdingKinds.map(k=><option key={k} value={k}>{labels[k]} · {holdings[k].cost} cr</option>)}</select></label>
 <label>{t('Locatie','Location')}<select required value={site} onChange={e=>setSite(e.target.value)}><option value="">—</option>{places.map(l=><option key={l.id} value={l.id}>{l.name} · {l.kind}</option>)}</select></label>
 <label>{t('Eigenaar & betaalrekening','Owner & funding account')}<select required value={owner} onChange={e=>setOwner(e.target.value)}><option value="">—</option>{data.accounts.map(a=><option key={a.id} value={a.id}>{a.name} · {a.balance} cr</option>)}</select></label></div>
 <button className="primary" disabled={busy||!name.trim()||!site||!available||available.balance<holdings[kind].cost}>{t('Bouwen','Construct')} · {holdings[kind].cost} cr</button></form></section>}
 </>}</>;
}
