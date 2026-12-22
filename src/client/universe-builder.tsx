import React,{useEffect,useState} from 'react';
import {universe} from '../shared/universe';
import {emptyUniverse,type UniverseDraft,type UniverseProfile} from '../shared/universe-builder';
import {canManage,type Campaign} from '../shared/model';
type Lang='nl'|'en';
export function UniverseFields({draft,onChange,lang}:{draft:UniverseDraft;onChange:(v:UniverseDraft)=>void;lang:Lang}){
 const t=(n:string,e:string)=>lang==='nl'?n:e;
 return <>
  <label>{t('Naam universum','Universe name')}<input value={draft.name} required maxLength={120} onChange={e=>onChange({...draft,name:e.target.value})}/></label>
  <label>{t('Wereldbeschrijving','Setting premise')}<textarea value={draft.premise} required maxLength={4000} rows={5} onChange={e=>onChange({...draft,premise:e.target.value})}/></label>
  <label>{t('Technologie en beperkingen','Technology and limitations')}<textarea value={draft.technology} maxLength={500} rows={3} onChange={e=>onChange({...draft,technology:e.target.value})}/></label>
  <label>{t('Sfeer en thema’s','Tone and themes')}<textarea value={draft.tone} maxLength={500} rows={3} onChange={e=>onChange({...draft,tone:e.target.value})}/></label>
 </>;
}
export function UniverseBuilder({campaign,lang,api,refreshKey,report,go}:{campaign?:Campaign;lang:Lang;api:<T>(path:string,method?:string,body?:unknown)=>Promise<T>;refreshKey:number;report:(e:unknown)=>void;go:(p:'factions'|'galaxy'|'multiplayer'|'community')=>void}){
 const t=(n:string,e:string)=>lang==='nl'?n:e;
 const [profile,setProfile]=useState<UniverseProfile|null>(null),[draft,setDraft]=useState<UniverseProfile|null>(null),[busy,setBusy]=useState(false);
 const path='/campaigns/'+campaign?.id+'/universe';
 useEffect(()=>{let alive=true;if(campaign)void api<UniverseProfile>(path).then(v=>{if(alive)setProfile(v);}).catch(report);return()=>{alive=false;};},[path,refreshKey]);
 if(campaign&&!profile)return <section className="panel">{t('Universum laden…','Loading universe…')}</section>;
 if(!campaign||profile?.kind==='nexus')return <section className="panel"><h1>{universe.name}</h1><h2>{universe.era} · {universe.date}</h2><p>{universe.premise}</p><h2>{t('Oorspronkelijke facties','Original factions')}</h2>{universe.factions.map(f=><div className="mp-objective" key={f.name}><h3>{f.name}</h3><span className="tag">{f.affiliation}</span><p>{f.description}</p></div>)}<p className="muted">{t('Kies Astronivar Core bij een nieuwe campagne om je eigen universum te bouwen.','Choose Astronivar Core when creating a campaign to build your own universe.')}</p>{campaign&&<button className="outline" onClick={()=>go('factions')}>{t('Campagnefacties','Campaign factions')}</button>}</section>;
 const p=profile!;
 return <><section className="hero"><div className="eyebrow">ASTRONIVAR CORE · {t('Eigen universum','Custom universe')}</div><h1>{p.name}</h1><p className="preserve">{p.premise}</p><div className="hero-meta"><span>{campaign?.era}</span><span>{campaign?.galaxyDate}</span></div></section>
 <div className="dashboard-grid"><section className="panel"><h2>{t('Wereldinstellingen','Setting guide')}</h2><h3>{t('Technologie','Technology')}</h3><p className="preserve">{p.technology||t('Nog niet bepaald','Not defined yet')}</p><h3>{t('Sfeer en thema’s','Tone and themes')}</h3><p className="preserve">{p.tone||t('Nog niet bepaald','Not defined yet')}</p>{campaign&&canManage(campaign.role)&&!draft&&<button className="primary" onClick={()=>setDraft(p)}>{t('Bewerk universum','Edit universe')}</button>}</section>
 <section className="panel"><h2>{t('Bouw je wereld','Build your world')}</h2><p>{t('Maak eigen facties, locaties en routes. De AI-GM gebruikt jouw wereldbeschrijving en zichtbare facties.','Create your own factions, locations and routes. The AI GM draws on your setting guide and visible factions.')}</p><div className="button-group"><button className="outline" onClick={()=>go('factions')}>{t('Facties','Factions')}</button><button className="outline" onClick={()=>go('galaxy')}>{t('Galaxykaart','Galaxy map')}</button><button className="outline" onClick={()=>go('multiplayer')}>Multiplayer</button></div><p className="muted">{t('Core-campagnes kunnen samenwerken met andere Core-campagnes in dezelfde continuïteit. Nexus Global Missions blijven gescheiden; openbare Meet & Play-events zijn beschikbaar.','Core campaigns can cooperate with other Core campaigns in the same continuity. Nexus Global Missions stay separate; public Meet & Play events remain available.')}</p><button className="outline" onClick={()=>go('community')}>Meet &amp; Play</button></section></div>
 {draft&&campaign&&canManage(campaign.role)&&<section className="panel form-panel"><h2>{t('Universum aanpassen','Edit universe')}</h2><form onSubmit={e=>{e.preventDefault();setBusy(true);const {kind,...body}=draft;void api(path,'PUT',body).then(async()=>{setProfile(await api<UniverseProfile>(path));setDraft(null);}).catch(report).finally(()=>setBusy(false));}}><UniverseFields draft={draft} lang={lang} onChange={v=>setDraft({...draft,...v})}/><div className="button-group"><button className="primary" disabled={busy}>{t('Opslaan','Save')}</button><button type="button" className="outline" disabled={busy} onClick={()=>setDraft(null)}>{t('Annuleren','Cancel')}</button></div></form></section>}</>;
}
