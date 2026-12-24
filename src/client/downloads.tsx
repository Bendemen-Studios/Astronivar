import React,{useEffect,useState} from 'react';
import {licenseNames} from '../shared/ip-licenses';
import {hasDownloadAccess,LicenseApiError,licenseRequest,type LicenseAccount} from './license-account';
type DownloadState={kind:'loading'|'guest'|'error';message?:string}|{kind:'account';account:LicenseAccount};
const items=[
 {id:'assets',format:'JSON',en:'Astronivar Core asset pack',nl:'Astronivar Core-assetpakket',descriptionEn:'Reusable starter assets and the license grant for your own universe.',descriptionNl:'Herbruikbare startassets en jouw licentie voor een eigen universum.',url:'/api/licenses/download'},
 {id:'en',format:'PDF · EN',en:'Astronivar Core Rulebook',nl:'Astronivar Core Rulebook',descriptionEn:'Complete English tabletop rulebook.',descriptionNl:'Het volledige Engelstalige tabletopregelboek.',url:'/api/licenses/rulebook/en'},
 {id:'nl',format:'PDF · NL',en:'Astronivar Core Regelboek',nl:'Astronivar Core Regelboek',descriptionEn:'Complete Dutch tabletop rulebook.',descriptionNl:'Het volledige Nederlandstalige tabletopregelboek.',url:'/api/licenses/rulebook/nl'}
] as const;
export function DownloadsContent({nl,state,retry}:{nl:boolean;state:DownloadState;retry:()=>void}){
 const t=(en:string,du:string)=>nl?du:en,account=state.kind==='account'?state.account:null,allowed=hasDownloadAccess(account);
 const active=account?.commercial.filter(c=>c.active)??[];
 return <article className="panel legal-document license-page downloads-page">
 <div className="page-heading"><div><h1>{t('Downloads','Downloads')}</h1><p>{t('Download the Astronivar Core rules and licensed assets. Astronivar Nexus is not included.','Download de Astronivar Core-spelregels en gelicentieerde assets. Astronivar Nexus valt hier niet onder.')}</p></div><a className="outline" href="/licenses">{t('Manage licenses','Licenties beheren')}</a></div>
 <section className="history-card" aria-live="polite">
 {state.kind==='loading'?<p>{t('Checking your license…','Licentie controleren…')}</p>:state.kind==='guest'?<><h2>{t('Sign in to download','Log in om te downloaden')}</h2><p>{t('You need an account and an accepted free license or active commercial license.','Je hebt een account en een geaccepteerde gratis licentie of actieve commerciële licentie nodig.')}</p><div className="button-group"><a className="primary" href="/?next=downloads">{t('Sign in or register','Log in of registreer')}</a><a className="outline" href="/licenses">{t('View licenses','Bekijk licenties')}</a></div></>:state.kind==='error'?<><p role="alert">{t('Unable to verify your license.','Je licentie kon niet worden gecontroleerd.')} {state.message}</p><button className="outline" type="button" onClick={retry}>{t('Try again','Opnieuw proberen')}</button></>:allowed?<><h2>{t('Downloads unlocked','Downloads beschikbaar')}</h2><p>{[...(account?.free?[licenseNames.free]:[]),...active.map(c=>licenseNames[c.tier])].join(' · ')}</p><p>{t('Your license conditions apply, including attribution and commercial-use limits where applicable.','Je licentievoorwaarden gelden, inclusief naamsvermelding en beperkingen voor commercieel gebruik waar van toepassing.')}</p></>:<><h2>{t('License required','Licentie vereist')}</h2><p>{t('Accept the free license for non-commercial use or activate a commercial license to unlock downloads.','Accepteer de gratis licentie voor niet-commercieel gebruik of activeer een commerciële licentie om downloads beschikbaar te maken.')}</p><a className="primary" href="/licenses">{t('Choose or accept a license','Kies of accepteer een licentie')}</a></>}
 </section>
 <div className="license-grid downloads-grid">{items.map(item=>{
 const ready=allowed&&(item.id==='assets'||account?.rulebooks?.[item.id]===true);
 return <section className="license-card download-card" key={item.id}><span className="tag">{item.format}</span><h2>{t(item.en,item.nl)}</h2><p>{t(item.descriptionEn,item.descriptionNl)}</p>{ready?<a className="primary" href={item.url} download>{t('Download','Download')}</a>:<span className="muted">{state.kind==='loading'?t('Checking availability…','Beschikbaarheid controleren…'):allowed?t('Temporarily unavailable','Tijdelijk niet beschikbaar'):t('Locked — license required','Vergrendeld — licentie vereist')}</span>}</section>;
 })}</div>
 <p className="muted">{t('Need help accessing your files? Contact','Hulp nodig met je downloads? Neem contact op via')} <a href="mailto:info@bendemen.nl">info@bendemen.nl</a>.</p>
 </article>;
}
export function DownloadsPage({nl}:{nl:boolean}){
 const [state,setState]=useState<DownloadState>({kind:'loading'}),[revision,setRevision]=useState(0);
 useEffect(()=>{let stale=false,sequence=0;async function load(){const id=++sequence;try{const account=await licenseRequest<LicenseAccount>('me');if(!stale&&id===sequence)setState({kind:'account',account});}catch(e){if(!stale&&id===sequence)setState(e instanceof LicenseApiError&&e.status===401?{kind:'guest'}:{kind:'error',message:e instanceof Error?e.message:undefined});}}void load();const timer=setInterval(()=>void load(),30000);const focus=()=>void load();window.addEventListener('focus',focus);return()=>{stale=true;clearInterval(timer);window.removeEventListener('focus',focus);};},[revision]);
 return <DownloadsContent nl={nl} state={state} retry={()=>{setState({kind:'loading'});setRevision(n=>n+1);}}/>;
}
