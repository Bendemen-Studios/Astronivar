import React,{useEffect,useState} from 'react';
import {TIERS,type AdminPlanGrant,type PaidTier,type PlanView} from '../shared/plans';
import type {Api,Lang} from './story';
export function PlanGrants({path,data,lang,api,refreshKey,onUpdate,report}:{path:string;data:PlanView;lang:Lang;api:Api;refreshKey:number;onUpdate:()=>Promise<void>;report:(e:unknown)=>void}){
 const t=(n:string,e:string)=>lang==='nl'?n:e;
 const [rows,setRows]=useState<AdminPlanGrant[]>([]),[busy,setBusy]=useState(false),[tier,setTier]=useState<PaidTier>('constellation'),[days,setDays]=useState(''),[reason,setReason]=useState('');
 const endpoint=path+'/grants',fmt=(ms:number|null)=>ms===null?t('Onbeperkt','No expiry'):new Date(ms).toLocaleString(lang==='nl'?'nl-NL':'en-GB');
 const reload=()=>api<AdminPlanGrant[]>(endpoint).then(setRows);
 useEffect(()=>{let alive=true;void api<AdminPlanGrant[]>(endpoint).then(r=>{if(alive)setRows(r);}).catch(report);return()=>{alive=false;};},[endpoint,refreshKey]);
 async function act(fn:()=>Promise<unknown>){setBusy(true);try{await fn();await reload();await onUpdate();}catch(e){report(e);}finally{setBusy(false);}}
 return <section className="panel">
  <div className="panel-heading"><h2>{t('Gratis tier toewijzen','Complimentary campaign plan')}</h2><span className="tag private">Admin</span></div>
  <p>{t('Geef deze campagne kosteloos toegang tot een betaalde tier. Dit creëert geen betaling, factuur of automatische verlenging.','Gift this campaign access to a paid tier at no cost. This creates no payment, invoice or automatic renewal.')}</p>
  {data.billing&&['pending','active'].includes(data.billing.state)&&<p className="feedback error">{t('Er bestaat een Mollie-abonnement of open betaling. Een gift verandert of stopt die niet; regel de betaalde opzegging apart met de betaler.','A Mollie subscription or pending payment exists. A gift does not change or cancel it; arrange paid cancellation separately with the payer.')}</p>}
  {data.grant&&<div className="mp-objective"><h3>{TIERS[data.grant.tier].name}</h3><p>{t('Geldig tot','Valid until')}: {fmt(data.grant.expiresAt)}</p><button className="outline" disabled={busy} onClick={()=>{if(confirm(t('Gift intrekken? De normale betaalde tier of Free wordt weer toegepast.','Revoke this gift? The usual paid tier or Free will apply.')))void act(()=>api(endpoint+'/'+data.grant!.id,'DELETE'));}}>{t('Gift intrekken','Revoke gift')}</button></div>}
  <form onSubmit={e=>{e.preventDefault();if(!data.grant||confirm(t('Bestaande gift vervangen?','Replace the existing gift?')))void act(async()=>{await api(endpoint,'POST',{tier,durationDays:days===''?null:Number(days),reason});setReason('');});}}>
   <label>{t('Tier','Plan')}<select value={tier} onChange={e=>setTier(e.target.value as PaidTier)}>{(['adventure','voyager','navigator','constellation'] as const).map(v=><option key={v} value={v}>{TIERS[v].name} · {TIERS[v].players} {t('spelers','players')}</option>)}</select></label>
   <label>{t('Looptijd','Duration')}<select value={days} onChange={e=>setDays(e.target.value)}><option value="">{t('Onbeperkt','No expiry')}</option>{[7,30,90,365].map(d=><option value={d} key={d}>{d} {t('dagen','days')}</option>)}</select></label>
   <label>{t('Interne reden (optioneel)','Internal reason (optional)')}<input maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <button className="primary" disabled={busy}>{data.grant?t('Gift vervangen','Replace gift'):t('Gratis tier toewijzen','Grant free plan')}</button>
  </form>
  <h3>{t('Toewijzingsgeschiedenis','Grant history')}</h3>
  {rows.length===0?<p className="muted">{t('Nog geen toewijzingen.','No grants yet.')}</p>:rows.map(r=><article className="history-card" key={r.id}><h4>{TIERS[r.tier].name} · {r.active?t('Actief','Active'):r.revokedAt!==null?t('Ingetrokken','Revoked'):t('Verlopen','Expired')}</h4><small>{r.grantedBy} · {fmt(r.grantedAt)} · {t('Geldig tot','Until')} {fmt(r.expiresAt)}</small>{r.reason&&<p>{r.reason}</p>}{r.revokedAt!==null&&<small>{t('Ingetrokken door','Revoked by')} {r.revokedBy} · {fmt(r.revokedAt)}</small>}</article>)}
 </section>;
}
