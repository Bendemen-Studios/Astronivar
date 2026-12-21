import {useEffect,useState} from 'react';
import {canPlay,type Campaign,type Character} from '../shared/model';
import type {Api,Lang} from './story';
type Data={enabled:boolean;turns:{id:string;characterName:string;action:string;narration:string|null;at:number}[]};
export function AiGm({campaign,lang,api,refreshKey,userId,report}:{campaign:Campaign;lang:Lang;api:Api;refreshKey:number;userId:string;report:(e:unknown)=>void}){
 const t=(nl:string,en:string)=>lang==='nl'?nl:en,base='/campaigns/'+campaign.id,path=base+'/ai-gm';
 const [data,setData]=useState<Data|null>(null),[chars,setChars]=useState<Character[]>([]),[busy,setBusy]=useState(false),[action,setAction]=useState('');
 const load=()=>api<Data>(path).then(setData);
 useEffect(()=>{void load().catch(report);if(canPlay(campaign.role))void api<Character[]>(base+'/characters').then(c=>setChars(c.filter(x=>x.ownerId===userId&&x.status==='active'))).catch(report);},[base,refreshKey,campaign.role]);
 return <section className="panel"><div className="panel-heading"><h2>AI Game Master</h2><span className="tag">{data?.enabled?'Online':'Unavailable'}</span></div><p className="muted">{t('Speel samen en beschrijf je acties. De AI vertelt het verhaal en stelt dobbelsteenworpen voor, maar wijzigt geen persoonlijke gegevens.','Play together and describe your actions. The AI narrates and suggests dice checks without editing character data.')}</p>
 {data?.turns.map(turn=><article className="history-card" key={turn.id}><strong>{turn.characterName}</strong><p>{turn.action}</p><small>AI GM</small><p className="preserve">{turn.narration||(Date.now()-turn.at>120000?t('Antwoord onderbroken.','Response interrupted.'):t('Antwoord wordt verwerkt…','Response pending…'))}</p></article>)}
 {data?.enabled&&canPlay(campaign.role)&&<form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);try{await api(path,'POST',{characterId:f.get('characterId'),action});setAction('');await load();}catch(e){report(e);}finally{setBusy(false);}}}><label>{t('Personage','Character')}<select name="characterId" required>{chars.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>{t('Wat doe je?','What do you do?')}<textarea required maxLength={1000} value={action} onChange={e=>setAction(e.target.value)}/></label><small>{t('Maximaal 20 AI-acties per campagne per dag, één per minuut.','Up to 20 AI actions per campaign per day, one per minute.')}</small><button className="primary" disabled={busy||!chars.length}>{busy?t('Bezig…','Thinking…'):t('Voer actie uit','Submit action')}</button></form>}
 </section>;
}
