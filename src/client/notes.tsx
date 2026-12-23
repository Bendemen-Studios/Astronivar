import {useEffect,useRef,useState} from 'react';
import {canManage,type Campaign} from '../shared/model';
import {NOTE_SEGMENT_MS,NOTE_MAX_AUDIO,NOTE_MAX_CHUNK,NOTE_MAX_DRAFT,type NoteData} from '../shared/notes';
type Lang='nl'|'en';
type API=<T>(path:string,method?:string,body?:unknown)=>Promise<T>;
type Props={campaign:Campaign;sessionId:string;lang:Lang;refreshKey:number;api:API;report:(e:unknown)=>void};
type Clip={id:string;blob:Blob;lang:Lang};
type Machine={token:string|null;want:boolean;disposed:boolean;paused:boolean;uploading:boolean;stopInProgress:boolean;recorder:MediaRecorder|null;timer:number|null;heartbeat:number|null;stream:MediaStream|null;mic:MediaStream|null;context:AudioContext|null;queue:Clip[];signature:string;discard:boolean};
const makeMachine=():Machine=>({token:null,want:false,disposed:false,paused:false,uploading:false,stopInProgress:false,recorder:null,timer:null,heartbeat:null,stream:null,mic:null,context:null,queue:[],signature:'',discard:false});
const uuid=()=>crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),(x,i)=>((i===4||i===6||i===8||i===10)?'-':'')+(i===6?(x&15)|64:i===8?(x&63)|128:x).toString(16).padStart(2,'0')).join('');
const message=(e:unknown)=>e instanceof Error?e.message:String(e);
export async function wavClip(blob:Blob){
 const ctx=new AudioContext();let decoded:AudioBuffer;try{decoded=await ctx.decodeAudioData(await blob.arrayBuffer());}finally{await ctx.close();}
 const frames=Math.max(1,Math.ceil(decoded.duration*16000));if(44+frames*2>NOTE_MAX_AUDIO)throw Error('Audio clip too long');
 const offline=new OfflineAudioContext(1,frames,16000),src=offline.createBufferSource();src.buffer=decoded;src.connect(offline.destination);src.start();const rendered=await offline.startRendering();
 const pcm=rendered.getChannelData(0),ab=new ArrayBuffer(44+frames*2),v=new DataView(ab);const write=(at:number,x:string)=>{for(let i=0;i<x.length;i++)v.setUint8(at+i,x.charCodeAt(i));};
 write(0,'RIFF');v.setUint32(4,ab.byteLength-8,true);write(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);write(36,'data');v.setUint32(40,frames*2,true);
 for(let i=0;i<frames;i++){const n=Math.max(-1,Math.min(1,pcm[i]));v.setInt16(44+i*2,n<0?n*32768:n*32767,true);}
 return new Blob([ab],{type:'audio/wav'});
}
function useNotes({campaign,sessionId,refreshKey,api,report}:Props){
 const path='/campaigns/'+campaign.id+'/notes/'+sessionId;
 const [data,setData]=useState<NoteData|null>(null),[error,setError]=useState(''),seq=useRef(0);
 async function load(){const n=++seq.current;try{const d=await api<NoteData>(path);if(n===seq.current)setData(d);}catch(e){if(n===seq.current){setError(message(e));report(e);}}}
 useEffect(()=>{void load();const timer=window.setInterval(()=>void load(),15000);return()=>{seq.current++;clearInterval(timer);};},[path,refreshKey]);
 return {path,data,error,setError,load};
}
export function LiveNotes(props:Props&{visible:boolean;remoteStreams:MediaStream[];peerSignature:string}){
 const {campaign,lang,api,visible,remoteStreams,peerSignature}=props,t=(nl:string,en:string)=>lang==='nl'?nl:en,gm=canManage(campaign.role),{path,data,error,setError,load}=useNotes(props);
 const [consent,setConsent]=useState(false),[source,setSource]=useState<'mic'|'mix'>('mic'),[state,setState]=useState('idle'),[count,setCount]=useState(0),[busy,setBusy]=useState(false);
 const machine=useRef<Machine>(makeMachine());const latestPeers=useRef(peerSignature);latestPeers.current=peerSignature;
 const mounted=useRef(true);
 function update(){if(mounted.current){const m=machine.current;setCount(m.queue.length);setState(m.paused?'paused':m.want?'recording':m.token?'processing':'idle');}}
 function cleanupMedia(m:Machine){m.mic?.getTracks().forEach(x=>x.stop());m.mic=null;if(m.context){void m.context.close().catch(()=>{});m.context=null;}m.stream=null;}
 async function release(m:Machine){
  if(!m.token||m.stopInProgress)return;m.stopInProgress=true;
  const token=m.token;try{await api(path+'/stop','POST',{token});}catch(e){if(!m.disposed)setError(message(e));}
  if(m.token===token){m.token=null;if(m.heartbeat!==null)clearInterval(m.heartbeat);m.heartbeat=null;m.paused=false;}
  m.stopInProgress=false;update();if(!m.disposed)void load();
 }
 function stopCapture(m:Machine,discard=false){m.want=false;if(discard)m.discard=true;if(m.timer!==null)clearTimeout(m.timer);m.timer=null;
  if(m.recorder){if(m.recorder.state!=='inactive')m.recorder.stop();}else{cleanupMedia(m);if(!m.uploading&&!m.queue.length&&!m.paused)void release(m);}update();}
 async function pump(m:Machine){
  if(m.disposed||m.uploading||m.paused||!m.token)return;
  m.uploading=true;
  try{while(m.queue.length&&!m.disposed&&!m.paused){
   const clip=m.queue[0];
   if(clip.blob.size>NOTE_MAX_AUDIO)throw Error(t('Opname te groot. Verwijder deze opname.','Clip too large. Discard this clip.'));
   const wav=await wavClip(clip.blob);if(m.disposed||m.discard||!m.queue.length)break;const r=await fetch('/api'+path+'/audio',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'audio/wav','x-recording-id':m.token,'x-chunk-id':clip.id,'x-note-language':clip.lang},body:wav});
   if(!r.ok){const j=await r.json().catch(()=>({}));throw Error(j.error||'Audio upload failed: '+r.status);}
   m.queue.shift();update();if(!m.disposed)void load();
  }}catch(e){if(!m.disposed){m.paused=true;setError(message(e));stopCapture(m);}}
  finally{m.uploading=false;update();if(!m.want&&!m.recorder&&!m.queue.length&&!m.paused&&!m.disposed)void release(m);}
 }
 function segment(m:Machine,recordLang:Lang){
  if(!m.want||!m.stream||m.disposed)return;
  const supported=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(x=>MediaRecorder.isTypeSupported(x));
  if(!supported){m.paused=true;setError(t('Deze browser heeft geen ondersteund audioformaat.','This browser has no supported audio format.'));stopCapture(m,true);return;}
  let recorder:MediaRecorder;try{recorder=new MediaRecorder(m.stream,{mimeType:supported,audioBitsPerSecond:32000});}catch(e){m.paused=true;setError(message(e));stopCapture(m,true);return;}
  m.recorder=recorder;const parts:Blob[]=[];
  recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
  recorder.onerror=()=>{m.paused=true;if(!m.disposed)setError(t('Microfoonopname mislukt.','Audio recording failed.'));stopCapture(m,true);};
  recorder.onstop=()=>{
   if(m.timer!==null)clearTimeout(m.timer);m.timer=null;m.recorder=null;
   if(!m.disposed&&!m.discard&&parts.length)m.queue.push({id:uuid(),blob:new Blob(parts,{type:recorder.mimeType}),lang:recordLang});
   m.discard=false;
   if(m.queue.length>=3&&m.want){m.want=false;if(!m.disposed)setError(t('Opname gepauzeerd: transcriptie loopt achter.','Recording paused: transcription is falling behind.'));}
   if(m.want&&!m.disposed)segment(m,recordLang);else cleanupMedia(m);
   update();if(!m.disposed)void pump(m);
  };
  try{recorder.start();m.timer=window.setTimeout(()=>{if(recorder.state!=='inactive')recorder.stop();},NOTE_SEGMENT_MS);}catch(e){m.recorder=null;m.paused=true;setError(message(e));stopCapture(m,true);}
 }
 async function start(){
  const m=machine.current;
  if(!consent||m.token||busy||!data?.recordingEnabled||!data.consentReady||data.recording)return;
  setBusy(true);setError('');m.paused=false;try{
   if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')throw Error(t('Opname vereist HTTPS en een ondersteunde browser.','Recording requires HTTPS and a supported browser.'));
   m.mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
   if(m.disposed){cleanupMedia(m);return;}
   if(source==='mix'){
    m.context=new AudioContext();await m.context.resume();const dest=m.context.createMediaStreamDestination();
    for(const s of [m.mic,...remoteStreams])for(const track of s.getAudioTracks().filter(x=>x.readyState==='live')){const node=m.context.createMediaStreamSource(new MediaStream([track]));node.connect(dest);}
    m.stream=dest.stream;
   }else m.stream=m.mic;
   const r=await api<{token:string}>(path+'/start','POST',{consent:true});m.token=r.token;
   if(m.disposed){cleanupMedia(m);await release(m);return;}
   if(latestPeers.current!==peerSignature){setConsent(false);cleanupMedia(m);await release(m);throw Error(t('De deelnemers zijn veranderd. Vraag opnieuw toestemming.','Participants changed. Obtain consent again.'));}m.signature=peerSignature;m.want=true;m.heartbeat=window.setInterval(()=>{if(m.token)void api(path+'/heartbeat','POST',{token:m.token}).catch(e=>{if(!m.disposed){m.paused=true;setError(message(e));stopCapture(m,true);}});},30000);
   m.mic.getAudioTracks().forEach(track=>track.addEventListener('ended',()=>{if(m.want){setError(t('Microfoonverbinding verbroken.','Microphone disconnected.'));stopCapture(m,true);}},{once:true}));
   segment(m,lang);update();void load();
  }catch(e){setError(message(e));stopCapture(m,true);cleanupMedia(m);}finally{if(!m.disposed)setBusy(false);}
 }
 function discard(){const m=machine.current;if(!confirm(t('Niet verwerkte audio verwijderen?','Discard unprocessed audio?')))return;m.queue=[];m.paused=false;stopCapture(m,true);if(!m.uploading)void release(m);update();}
 useEffect(()=>{const m=machine.current;if(m.want&&m.signature!==peerSignature){setConsent(false);setError(t('De deelnemers zijn veranderd. Opname gestopt; vraag opnieuw toestemming.','Participants changed. Recording stopped; obtain consent again.'));stopCapture(m,true);}},[peerSignature]);
 useEffect(()=>{const m=machine.current;mounted.current=true;const warn=(e:BeforeUnloadEvent)=>{if(m.token||m.queue.length){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',warn);return()=>{mounted.current=false;m.disposed=true;m.want=false;m.queue=[];m.discard=true;if(m.timer!==null)clearTimeout(m.timer);if(m.heartbeat!==null)clearInterval(m.heartbeat);if(m.recorder&&m.recorder.state!=='inactive')m.recorder.stop();cleanupMedia(m);if(m.token)void release(m);window.removeEventListener('beforeunload',warn);};},[path]);
 const previouslyRecording=useRef(false);
 useEffect(()=>{const m=machine.current;if(previouslyRecording.current&&data&&!data.recording&&m.token){m.queue=[];m.paused=false;stopCapture(m,true);void release(m);setConsent(false);}previouslyRecording.current=!!data?.recording;},[data?.recording]);
 const mine=state!=='idle';
 if(!visible&&!mine&&!data?.recording)return null;
 if(data?.expired)return null;
 return <section className="note-panel"><div className="panel-heading"><h3>{t('AI-notulist','AI note taker')}</h3>{(data?.recording||mine)&&<span className="tag private" role="status">● {t('Notulist actief','Note taker active')}</span>}</div>
 {error&&<div className="feedback error" role="alert">{error}<button onClick={()=>setError('')}>×</button></div>}
 {(data?.recording||mine)&&<p className="muted">{t('Er wordt audio verwerkt voor een privétranscript. Je kunt toestemming hieronder direct intrekken.','Audio is being processed for a private transcript. Withdraw your consent below at any time.')}</p>}
 {data?.recordingEnabled&&<><p>{t('Optioneel: geef per sessie toestemming voor audioverwerking door Ollama, geredigeerde notulen en verwijdering na één jaar. Weigeren verandert je speeltoegang niet. Intrekken stopt de opname en verwijdert bestaande audiofragmenttranscripties, concept en afgeleid verslag.','Optional: consent per session to Ollama audio processing, redacted notes and deletion after one year. Refusing does not affect play. Withdrawal stops recording and deletes existing audio transcripts, draft and derived report.')}</p><div className="button-group"><button className="outline" disabled={busy} onClick={()=>{setBusy(true);void api(path+'/consent','POST',{granted:!data.consentGiven}).then(load).catch(e=>setError(message(e))).finally(()=>setBusy(false));}}>{data.consentGiven?t('Toestemming intrekken','Withdraw recording consent'):t('Ik geef toestemming','I consent to recording')}</button><span className="tag">{data.consentGiven?t('Toestemming gegeven','Consent given'):t('Geen toestemming','No consent')}</span></div></>}
 {gm&&visible&&<>{!data?.recordingEnabled?<p className="muted">{t('Audio-opname is uitgeschakeld. Live voice en video blijven beschikbaar; gebruik handmatige notities in Geschiedenis.','Audio recording is disabled. Live voice and video remain available; use manual notes in History.')}</p>:!mine&&!data.recording&&<><p>{data.consentGranted}/{data.consentRequired} {t("vereiste toestemmingen","required consents")}</p><label>{t('Audiobron','Audio source')}<select value={source} onChange={e=>setSource(e.target.value as typeof source)}><option value="mic">{t('Microfoon / fysieke tafel','Microphone / physical table')}</option><option value="mix">{t('Microfoon + verbonden online deelnemers','Microphone + connected online participants')}</option></select></label><p className="muted">{t('Audio wordt in fragmenten naar je eigen Ollama-server gestuurd. Geen audiobestand op de server; alleen transcriptie. Gebruik een headset bij online opname.','Audio clips are sent to your own Ollama server. No audio file is kept on the server; only transcripts. Use a headset for online recording.')}</p><label className="check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t('Iedereen die fysiek aanwezig is, is geïnformeerd en heeft uitdrukkelijk toestemming gegeven.','Everyone physically present is informed and has explicitly consented to processing.')}</label><button className="primary" disabled={!consent||!data.consentReady||busy||source==='mix'&&!remoteStreams.some(s=>s.getAudioTracks().some(x=>x.readyState==='live'))} onClick={()=>void start()}>{t('Opname starten','Start recording')}</button></>}</>}
 {gm&&mine&&<><div className="live-actions"><span className="tag">{state==='recording'?t('Opnemen · fragmenten van 2 min','Recording · 2 min clips'):state==='paused'?t('Gepauzeerd','Paused'):t('Verwerken','Processing')} · {count} {t('in wachtrij','queued')}</span>{state==='recording'&&<button className="outline" onClick={()=>stopCapture(machine.current)}>{t('Stop opname','Stop recording')}</button>}{state==='paused'&&<><button className="outline" onClick={()=>{const m=machine.current;m.paused=false;setError('');update();void pump(m);}}>{t('Opnieuw verwerken','Retry processing')}</button><button className="outline" onClick={discard}>{t('Audio weggooien','Discard audio')}</button></>}</div><small>{t('Laat dit tabblad open tot de verwerking is afgerond.','Keep this tab open until processing completes.')}</small></>}
 {gm&&visible&&data&&<p className="muted">{data.chunks.length} {t('transcriptiefragmenten. Open Geschiedenis om het verhaalverslag te maken.','transcript clips. Open History to create the story report.')}</p>}</section>;
}
export function NoteReview(props:Props){
 const {lang,api}=props,t=(nl:string,en:string)=>lang==='nl'?nl:en,{path,data,error,setError,load}=useNotes(props);
 const [manual,setManual]=useState(''),[draft,setDraft]=useState(''),[baseRevision,setBaseRevision]=useState(0),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[consent,setConsent]=useState(false),[notice,setNotice]=useState('');
 useEffect(()=>{if(data&&!dirty){setDraft(data.draft);setBaseRevision(data.revision);}},[data,dirty]);
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);setError('');setNotice('');try{await fn();await load();}catch(e){setError(message(e));}finally{setBusy(false);}}
 if(!data)return <p>{error||t('Notities laden…','Loading notes…')}</p>;
 if(data.expired)return <p>{t("Notities automatisch verwijderd na één jaar.","Notes automatically deleted after one year.")}</p>;
 return <section className="panel note-review"><div className="panel-heading"><h2>{t('Privé AI-notities','Private AI notes')}</h2><span className="tag private">GM</span></div>
 {error&&<div className="feedback error" role="alert">{error}</div>}{notice&&<div className="feedback success" role="status">{notice}</div>}
 <p className="muted">{t('Controleer de transcriptie en het AI-concept op fouten en resterende persoonsgegevens. Niets wordt automatisch gepubliceerd.','Review transcript and AI draft for errors and remaining personal information. Nothing is published automatically.')}</p>
 <form onSubmit={e=>{e.preventDefault();void run(async()=>{await api(path+'/chunks','POST',{id:uuid(),text:manual});setManual('');});}}><label>{t('Handmatige notitie of transcript plakken','Add manual note or paste transcript')}<textarea required rows={3} maxLength={NOTE_MAX_CHUNK} value={manual} onChange={e=>setManual(e.target.value)}/></label><button className="outline" disabled={busy||!manual.trim()}>{t('Toevoegen','Add')}</button></form>
 <details><summary>{t('Transcriptie','Transcript')} ({data.chunks.length})</summary><div className="note-chunks">{data.chunks.map(c=><article className="history-card" key={c.id}><small>{new Date(c.createdAt).toLocaleString(lang==='nl'?'nl-NL':'en-GB')} · {c.source==='audio'?'AI':t('Handmatig','Manual')}</small><p className="preserve">{c.text}</p><button className="link" disabled={busy} onClick={()=>{if(confirm(t('Fragment verwijderen?','Delete clip?')))void run(async()=>{await api(path+'/chunks/'+c.id,'DELETE');});}}>{t('Verwijderen','Delete')}</button></article>)}</div></details>
 {data.enabled?<><label className="check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>{t('Ik heb toestemming om dit transcript door Ollama te laten samenvatten.','I have permission to send this transcript to Ollama for summarization.')}</label><button className="primary" disabled={busy||data.recording||dirty||!consent||!data.chunks.length} onClick={()=>{if(data.draft&&!confirm(t('Bestaand AI-concept vervangen?','Replace existing AI draft?')))return;void run(async()=>{await api(path+'/summarize','POST',{lang,revision:data.revision,consent:true});setDirty(false);});}}>{t('Verhaaloverzicht genereren','Generate story recap')}</button></>:<p className="muted">{t('AI uitgeschakeld; je kunt handmatig een concept schrijven.','AI disabled; you can write a draft manually.')}</p>}
 <label>{t('Concept verhaalverslag','Story report draft')}<textarea rows={9} maxLength={NOTE_MAX_DRAFT} value={draft} onChange={e=>{setDraft(e.target.value);setDirty(true);}}/></label><div className="button-group"><button className="outline" disabled={busy||!dirty} onClick={()=>void run(async()=>{await api(path+'/draft','PUT',{revision:baseRevision,draft});setDirty(false);setNotice(t('Concept opgeslagen','Draft saved'));})}>{t('Concept opslaan','Save draft')}</button>{dirty&&<button className="link" disabled={busy} onClick={()=>{setDirty(false);setDraft(data.draft);setBaseRevision(data.revision);}}>{t('Wijzigingen annuleren','Discard edits')}</button>}<button className="primary" disabled={busy||dirty||!data.draft.trim()||data.reportPublished} onClick={()=>{if(data.reportExists&&!confirm(t('Bestaand privéverslag vervangen?','Replace existing private report?')))return;void run(async()=>{await api(path+'/report','POST',{revision:data.revision,reportRevision:data.reportRevision});setNotice(t('Privéverslag opgeslagen; publiceer het zelf via Verslag bewerken.','Private report saved; publish it yourself via Edit report.'));});}}>{t('Opslaan als privé-sessieverslag','Save as private session report')}</button></div>
 {data.reportPublished&&<small>{t('Er is al een gepubliceerd verslag; bewerk dat afzonderlijk.','A published report exists; edit it separately.')}</small>}
 <button className="link" disabled={busy||data.recording} onClick={()=>{if(confirm(t('Alle transcriptie en AI-concept definitief verwijderen? Een apart sessieverslag blijft behouden.','Permanently delete transcripts and AI draft? A separate session report is kept.')))void run(async()=>{await api(path,'DELETE');setDirty(false);setNotice(t('Notities verwijderd','Notes deleted'));});}}>{t('Alle AI-notities verwijderen','Delete all AI notes')}</button></section>;
}

export function HistoricalNoteConsent(props:Props){
 const {lang,api}=props,t=(nl:string,en:string)=>lang==='nl'?nl:en,{path,data,error,setError,load}=useNotes(props);
 const [busy,setBusy]=useState(false);
 if(!data||data.expired||!data.consentGiven)return null;
 return <div>{error&&<p role="alert">{error}</p>}<button className="outline" disabled={busy} onClick={()=>{if(!confirm(t('Toestemming intrekken en uit audio afgeleide notities en verslag verwijderen?','Withdraw consent and delete audio-derived notes and report?')))return;setBusy(true);void api(path+'/consent','POST',{granted:false}).then(load).catch(e=>setError(message(e))).finally(()=>setBusy(false));}}>{t('Opnametoestemming intrekken','Withdraw recording consent')}</button></div>;
}
