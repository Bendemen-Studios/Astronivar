import React from 'react';
import {moduleRegistry,type AvailableModuleId} from '../shared/model';
export function ModuleDirectory({lang,go}:{lang:'nl'|'en';go:(id:AvailableModuleId)=>void}){
 const t=(nl:string,en:string)=>lang==='nl'?nl:en;
 return <>
  <h1>{t('Uitbreidingen','Expansion modules')}</h1>
  <section className="module-section" aria-labelledby="available-modules">
   <h2 id="available-modules">{t('Beschikbaar','Available')}</h2>
   <div className="module-grid">
    {moduleRegistry.filter(m=>m[3]==='available').map(([id,nl,en])=><article className="panel module" key={id}><h3>{t(nl,en)}</h3><button type="button" className="outline" aria-label={t('Open ','Open ')+t(nl,en)} onClick={()=>go(id)}>{t('Openen','Open')}</button></article>)}
   </div>
  </section>
  <section className="module-section" aria-labelledby="upcoming-modules">
   <h2 id="upcoming-modules">{t('Binnenkort','Upcoming')}</h2>
   <div className="module-grid">
    {moduleRegistry.filter(m=>m[3]==='upcoming').map(([id,nl,en])=><article className="panel module module-upcoming" key={id}><h3>{t(nl,en)}</h3></article>)}
   </div>
  </section>
 </>;
}
