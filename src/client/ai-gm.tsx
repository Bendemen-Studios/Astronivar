import {useEffect,useRef,useState} from 'react';
import {canPlay,canManage,type Campaign,type Character} from '../shared/model';
import type {IntelligenceView} from '../shared/intelligence';
import type {Api,Lang} from './story';
import {wavClip} from './notes';
type Turn={id:string;characterName:string;npcName:string|null;action:string;narration:string|null;at:number;language:Lang};
type Data={enabled:boolean;language:Lang;voice:boolean;transcription:boolean;turns:Turn[]};
export function AiGm({campaign,lang,api,refreshKey,userId,report,table=false}:{campaign:Campaign;lang:Lang;api:Api;refreshKey:number;userId:string;report:(e:unknown)=>void;table?:boolean}){
 const t=(nl:string,en:string)=>lang==='nl'?nl:en,base='/campaigns/'+campaign.id,path=base+'/ai-gm';
 const [data,setData]=useState<Data|null>(null),[chars,setChars]=useState<Character[]>([]),[busy,setBusy]=useState(false),[action,setAction]=useState(''),[npcs,setNpcs]=useState<IntelligenceView['npcs']>([]);
 const [recording,setRecording]=useState(false),[processing,setProcessing]=useState(false),[consent,setConsent]=useState(false),[auto,setAuto]=useState(false),[audioId,setAudioId]=useState(''),[audioError,setAudioError]=useState(''),[error,setError]=useState('');
 const audio=useRef<HTMLAudioElement>(null),seen=useRef<string|null>(null),rec=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),timer=useRef<number|null>(null),mounted=useRef(false),generation=useRef(0),seq=useRef(0),upload=useRef<AbortController|null>(null);
 const latest=data?.turns.filter(turn=>turn.narration).at(-1);
 const pending=!!data?.turns.some(turn=>!turn.narration&&Date.now()-Number(turn.at)<120000);
 const load=async()=>{const n=++seq.current;const d=await api<Data>(path);if(mounted.current&&n===seq.current)setData(d);};
 function cancelRecording(){generation.current++;upload.current?.abort();upload.current=null;if(timer.current!==null)clearTimeout(timer.current);timer.current=null;if(rec.current){rec.current.onstop=null;if(rec.current.state!=='inactive')rec.current.stop();rec.current=null;}stream.current?.getTracks().forEach(x=>x.stop());stream.current=null;setRecording(false);setProcessing(false);}
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;cancelRecording();audio.current?.pause();};},[base]);
 useEffect(()=>{void load().catch(report);const poll=setInterval(()=>void load().catch(()=>{}),5000);return()=>clearInterval(poll);},[base,refreshKey]);
 useEffect(()=>{let stale=false;void api<IntelligenceView>(base+'/intelligence').then(d=>{if(!stale)setNpcs(d.npcs);}).catch(report);if(canPlay(campaign.role))void api<Character[]>(base+'/characters').then(c=>{if(!stale)setChars(c.filter(x=>x.ownerId===userId&&x.status==='active'));}).catch(report);return()=>{stale=true;};},[base,refreshKey,campaign.role,userId]);
 useEffect(()=>{if(!data?.enabled||!data.voice){audio.current?.pause();setAuto(false);return;}if(latest&&seen.current!==latest.id){const first=seen.current===null;seen.current=latest.id;if(auto&&!first)setAudioId(latest.id);}},[data?.enabled,data?.voice,latest?.id,auto]);
 useEffect(()=>{if(audioId&&auto&&audio.current){setAudioError('');void audio.current.play().catch(()=>setAudioError(t('Druk op afspelen om de stem te horen.','Press play to hear the voice.')));}},[audioId,auto]);
 useEffect(()=>{if(!data?.enabled||!data.transcription)cancelRecording();},[data?.enabled,data?.transcription]);
 async function startRecording(){
  if(!consent||recording||processing||busy||!data?.enabled||!data.transcription)return;
  setError('');setProcessing(true);const n=++generation.current;audio.current?.pause();
  try{
   if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')throw Error(t('Microfoon niet beschikbaar. Gebruik tekst.','Microphone unavailable. Use text.'));
   const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
   if(!mounted.current||n!==generation.current){mic.getTracks().forEach(x=>x.stop());return;}
   stream.current=mic;const recorder=new MediaRecorder(mic);rec.current=recorder;const parts:Blob[]=[];
   recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
   recorder.onerror=()=>{cancelRecording();setError(t('Opname mislukt.','Recording failed.'));};
   recorder.onstop=async()=>{
    if(timer.current!==null)clearTimeout(timer.current);timer.current=null;mic.getTracks().forEach(x=>x.stop());stream.current=null;rec.current=null;setRecording(false);setProcessing(true);
    try{
     if(!parts.length)throw Error(t('Geen audio opgenomen.','No audio recorded.'));
     const wav=await wavClip(new Blob(parts,{type:recorder.mimeType}));if(n!==generation.current)return;
     const controller=new AbortController();upload.current=controller;
     const response=await fetch('/api'+path+'/transcribe',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'audio/wav','x-ai-voice-consent':'true'},body:wav,signal:controller.signal});
     const result=await response.json();if(!response.ok)throw Error(result.error||'Transcription failed');
     if(mounted.current&&n===generation.current){if(!result.text)setError(t('Geen spraak herkend.','No speech recognized.'));else setAction(old=>(old?old+' '+result.text:result.text).slice(0,1000));}
    }catch(e){if(mounted.current&&n===generation.current)setError(e instanceof Error?e.message:String(e));}
    finally{if(mounted.current&&n===generation.current){setProcessing(false);upload.current=null;}}
   };
   recorder.start();setRecording(true);setProcessing(false);timer.current=window.setTimeout(()=>{if(recorder.state!=='inactive')recorder.stop();},29000);
  }catch(e){if(n===generation.current){cancelRecording();setError(e instanceof Error?e.message:String(e));}}
 }
 const play=(id:string)=>{setAudioError('');if(audioId===id){void audio.current?.play().catch(()=>setAudioError(t('Afspelen mislukt.','Playback failed.')));}else{setAudioId(id);if(audio.current){audio.current.src='/api'+path+'/speech/'+id;void audio.current.play().catch(()=>setAudioError(t('Afspelen mislukt.','Playback failed.')));}}};
 if(table&&data&&!data.enabled&&!canManage(campaign.role))return null;
 return <section className="panel ai-gm-panel"><div className="panel-heading"><h2>AI Game Master</h2><span className="tag">{data?.enabled?t('Automatisch','Automatic'):t('Niet actief','Inactive')}</span></div>
 <p className="muted">{data?.enabled?t('Beschrijf je acties en speel samen. De AI vertelt het verhaal en gebruikt de openbare campagneregels.','Describe your actions and play together. The AI narrates using the public campaign rules.'):t('Activeer Automatic mode in de campagne-instellingen om de AI te gebruiken. De menselijke GM blijft beschikbaar.','Enable Automatic mode in campaign settings to use AI. Human GM remains available.')}</p>
 {data&&canManage(campaign.role)&&<label>{t('Taal van de Game Master','Game Master language')}<select value={data.language} disabled={busy||recording||processing||pending} onChange={async e=>{setBusy(true);try{await api(path+'/language','PUT',{language:e.target.value});await load();}catch(e){report(e);}finally{setBusy(false);}}}><option value="en">English</option><option value="nl">Nederlands</option></select></label>}
 {data?.enabled&&<div className="ai-voice-controls">
 {data.voice?<><label className="check"><input type="checkbox" checked={auto} onChange={e=>{setAuto(e.target.checked);if(!e.target.checked)audio.current?.pause();else if(latest)play(latest.id);}}/>{t('Lees nieuwe AI-antwoorden automatisch voor','Speak new AI responses automatically')}</label><audio ref={audio} src={audioId?'/api'+path+'/speech/'+audioId:undefined} controls preload="none" onError={()=>setAudioError(t('Stem niet beschikbaar; lees de tekst hieronder.','Voice unavailable; read the text below.'))}/><button type="button" className="outline" onClick={()=>audio.current?.pause()}>{t('Stop stem','Stop voice')}</button></>:<p className="muted">{t('Lokale AI-stem niet geconfigureerd. Tekstinvoer blijft werken.','Local AI voice not configured. Text remains available.')}</p>}
 {audioError&&<p role="status">{audioError}</p>}</div>}
 <div className="ai-gm-history" aria-live="polite">{data?.turns.map(turn=><article className="history-card" key={turn.id}><strong>{turn.characterName}{turn.npcName&&' → '+turn.npcName}</strong><p>{turn.action}</p><small>AI GM · {turn.language.toUpperCase()}</small><p className="preserve">{turn.narration||(Date.now()-Number(turn.at)>120000?t('Antwoord onderbroken.','Response interrupted.'):t('Antwoord wordt verwerkt…','Response pending…'))}</p>{data.enabled&&data.voice&&turn.narration&&<button type="button" className="outline" onClick={()=>play(turn.id)}>{t('Afspelen','Play narration')}</button>}</article>)}</div>
 {data?.enabled&&canPlay(campaign.role)&&<form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError('');try{await api(path,'POST',{characterId:f.get('characterId'),action,...(f.get('npcId')?{npcId:f.get('npcId')}:{})});setAction('');await load();}catch(e){report(e);}finally{setBusy(false);}}}><label>{t('Personage','Character')}<select name="characterId" required>{chars.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>{t('Praat met (optioneel)','Talk to (optional)')}<select name="npcId"><option value="">{t('Algemene actie','General action')}</option>{npcs.map(n=><option key={n.id} value={n.id}>{n.name}</option>)}</select></label><label>{t('Wat doe je?','What do you do?')}<textarea required maxLength={1000} value={action} onChange={e=>setAction(e.target.value)}/></label>
 {data.transcription&&<><label className="check"><input type="checkbox" checked={consent} onChange={e=>{setConsent(e.target.checked);if(!e.target.checked)cancelRecording();}}/>{t('Ik geef toestemming om mijn eigen microfoon tijdelijk lokaal te transcriberen. Alleen de door mij verzonden tekst wordt opgeslagen.','I consent to temporary local transcription of my own microphone. Only text I submit is saved.')}</label><div className="button-group">{recording?<button type="button" className="outline" onClick={()=>{if(rec.current?.state==='recording')rec.current.stop();}}>{t('Stop en transcribeer','Stop and transcribe')}</button>:<button type="button" className="outline" disabled={!consent||processing||busy||pending} onClick={()=>void startRecording()}>{processing?t('Spraak verwerken…','Transcribing…'):t('🎙 Spreek (max. 29 sec)','🎙 Speak (max. 29 sec)')}</button>}{(recording||processing)&&<button type="button" className="outline" onClick={cancelRecording}>{t('Annuleren','Cancel')}</button>}</div></>}
 {error&&<p className="feedback error" role="alert">{error}</p>}
 <small>{t('Geen dagelijks maximum; één actie tegelijk en minimaal 10 seconden tussen acties. Controleer gesproken tekst voordat je verzendt.','No daily cap; one action at a time and at least 10 seconds between actions. Review spoken text before submitting.')}</small><button className="primary" disabled={busy||pending||processing||recording||!chars.length||!action.trim()}>{busy||pending?t('Bezig…','Thinking…'):t('Voer actie uit','Submit action')}</button></form>}
 </section>;
}
