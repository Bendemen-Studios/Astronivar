import {useState} from 'react';
import {catalog,type CatalogKind,type CatalogEntry} from '../shared/catalog';
type Lang='nl'|'en';
export function CatalogPicker({lang,kinds,onPick}:{lang:Lang;kinds:CatalogKind[];onPick:(e:CatalogEntry)=>void}){
 const [q,setQ]=useState(''),[id,setId]=useState('');
 const rows=catalog.filter(e=>kinds.includes(e.kind)&&[e.name,e.model,e.category].join(' ').toLowerCase().includes(q.toLowerCase()));
 return <div className="catalog-picker"><label>{lang==='nl'?'Zoek in referentiecatalogus':'Search reference catalog'}<input value={q} onChange={e=>{setQ(e.target.value);setId('');}} placeholder="X-wing, Comlink…"/></label><label>{lang==='nl'?'Sjabloon':'Template'}<select value={id} onChange={e=>{setId(e.target.value);const selected=rows.find(x=>x.id===e.target.value);if(selected)onPick(selected);}}><option value="">{lang==='nl'?'Kies een sjabloon (optioneel)':'Choose a template (optional)'}</option>{rows.map(e=><option key={e.id} value={e.id}>{e.name} — {e.category}</option>)}</select></label></div>;
}
export function Catalog({lang}:{lang:Lang}){
 const t=(nl:string,en:string)=>lang==='nl'?nl:en;
 const [q,setQ]=useState(''),[kind,setKind]=useState<CatalogKind|'all'>('all');
 const rows=catalog.filter(e=>(kind==='all'||e.kind===kind)&&[e.name,e.category,e.model].join(' ').toLowerCase().includes(q.toLowerCase()));
 return <section className="panel"><div className="panel-heading"><h1>{t('Galactische catalogus','Galactic catalog')}</h1><span className="tag">{rows.length} / {catalog.length}</span></div><p>{t('Referenties voor je eigen campagne. Kies een sjabloon bij het aanmaken van een schip of inventarisitem. Spelwaarden bepaal je zelf.','References for your campaign. Select a template when creating a ship or inventory item. Define your own game statistics.')}</p><div className="fields-grid"><label>{t('Zoeken','Search')}<input value={q} onChange={e=>setQ(e.target.value)}/></label><label>{t('Type','Type')}<select value={kind} onChange={e=>setKind(e.target.value as typeof kind)}><option value="all">{t('Alles','All')}</option><option value="ship">{t('Schepen','Ships')}</option><option value="vehicle">{t('Voertuigen','Vehicles')}</option><option value="item">{t('Items','Items')}</option></select></label></div><div className="catalog-list">{rows.map(e=><article className="catalog-entry" key={e.id}><div><strong>{e.name}</strong><small>{e.category}{e.model&&e.model!==e.name?' · '+e.model:''}</small></div>{e.source?<a href={e.source} target="_blank" rel="noreferrer">{t('Bron','Source')} ↗</a>:<span className="tag">{t('Sjabloon','Template')}</span>}</article>)}</div></section>;
}
