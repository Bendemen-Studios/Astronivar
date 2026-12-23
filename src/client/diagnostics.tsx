import {useEffect,useRef,useState} from 'react';
type Lang='nl'|'en';
type Diagnostics={version:string;database:boolean;ai:{configured:boolean;reachable:boolean;models:{purpose:string;installed:boolean}[]};stun:boolean;turn:boolean;turnTls:boolean;origin:string;secure:boolean};
export function ServerDiagnostics({lang,api}:{lang:Lang;api:<T>(path:string)=>Promise<T>}){
 const t=(nl:string,en:string)=>lang==='nl'?nl:en;
 const [data,setData]=useState<Diagnostics|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const status=(ok:boolean)=>ok?t('OK','OK'):t('Niet beschikbaar','Unavailable');
 async function check(){setBusy(true);setError(false);try{setData(await api<Diagnostics>('/admin/diagnostics'));}catch{setError(true);setData(null);}finally{setBusy(false);}}
 return <section className="panel"><div className="panel-heading"><h2>{t('Serverdiagnose','Server diagnostics')}</h2><button className="outline" disabled={busy} onClick={()=>void check()}>{busy?t('Bezig…','Checking…'):t('Controleer','Run checks')}</button></div>{error&&<p role="alert">{t('Controle mislukt','Check failed')}</p>}{data&&<div role="status"><p>Astronivar v{data.version}</p><p>MariaDB: {status(data.database)}</p><p>Ollama: {data.ai.configured?status(data.ai.reachable):t('Niet ingesteld','Not configured')}</p>{data.ai.models.map(m=><p key={m.purpose}>{m.purpose} {t('model','model')}: {m.installed?t('Geïnstalleerd','Installed'):t('Ontbreekt','Missing')}</p>)}<p>STUN: {data.stun?t('Ingesteld','Configured'):t('Niet ingesteld','Not configured')}</p><p>{t('Publieke origin','Public origin')}: {data.origin}</p><p>TURN TLS: {data.turnTls?t('Ingesteld (niet getest)','Configured (not tested)'):t('Niet ingesteld','Not configured')}</p><p>TURN: {data.turn?t('Ingesteld','Configured'):t('Niet ingesteld','Not configured')}</p><p>{t('Beveiligde cookies','Secure cookies')}: {status(data.secure)}</p><small>{t('Modelbeschikbaarheid bewijst geen audio-ondersteuning. Test TURN en media bij Speeltafel.','Installed models do not prove audio support. Test TURN and media in Play table.')}</small></div>}</section>;
}
export function MediaDiagnostics({lang,iceServers}:{lang:Lang;iceServers:RTCIceServer[]}){
 const t=(nl:string,en:string)=>lang==='nl'?nl:en;
 const [result,setResult]=useState(''),[busy,setBusy]=useState(false);
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),pc=useRef<RTCPeerConnection|null>(null),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;stream.current?.getTracks().forEach(x=>x.stop());pc.current?.close();};},[]);
 async function media(kind:'audio'|'video'){
  setBusy(true);setResult('');
  try{
   if(!navigator.mediaDevices)throw Error();
   stream.current?.getTracks().forEach(x=>x.stop());
   const s=await navigator.mediaDevices.getUserMedia({audio:kind==='audio',video:kind==='video'});
   if(!alive.current){s.getTracks().forEach(x=>x.stop());return;}
   if(kind==='audio'){s.getTracks().forEach(x=>x.stop());stream.current=null;if(video.current)video.current.srcObject=null;}else{stream.current=s;if(video.current)video.current.srcObject=s;}
   setResult(kind==='audio'?t('Microfoon toegankelijk; test het geluid met een tweede speler.','Microphone accessible; verify sound with another player.'):t('Camera toegankelijk.','Camera accessible.'));
  }catch{if(alive.current)setResult(t('Geen toegang tot apparaat. Controleer HTTPS en toestemming.','Device unavailable. Check HTTPS and permissions.'));}finally{if(alive.current)setBusy(false);}
 }
 async function network(){
  setBusy(true);setResult('');
  let connection:RTCPeerConnection|undefined;
  try{
   if(!iceServers.length){setResult(t('Geen STUN/TURN ingesteld.','No STUN/TURN configured.'));return;}
   connection=new RTCPeerConnection({iceServers});pc.current=connection;
   const candidateTypes=new Set<string>();
   await new Promise<void>((resolve,reject)=>{
    const timer=setTimeout(resolve,12000);
    connection!.onicecandidate=e=>{if(e.candidate?.type)candidateTypes.add(e.candidate.type);if(!e.candidate){clearTimeout(timer);resolve();}};
    connection!.createDataChannel('diagnostic');
    void connection!.createOffer().then(offer=>connection!.setLocalDescription(offer)).catch(e=>{clearTimeout(timer);reject(e);});
   });
   if(alive.current)setResult('STUN: '+(candidateTypes.has('srflx')?t('geslaagd','passed'):t('niet aangetoond','not verified'))+' · TURN: '+(candidateTypes.has('relay')?t('geslaagd','passed'):t('niet aangetoond','not verified')));
  }catch{if(alive.current)setResult(t('WebRTC-test mislukt.','WebRTC test failed.'));}finally{connection?.close();pc.current=null;if(alive.current)setBusy(false);}
 }
 function stop(){stream.current?.getTracks().forEach(x=>x.stop());stream.current=null;if(video.current)video.current.srcObject=null;setResult(t('Preview gestopt.','Preview stopped.'));}
 return <details><summary>{t('Audio-, video- en verbindingstest','Audio, video & connection test')}</summary><p className="muted">{t('De tests nemen niet op en delen geen audio/video.','Tests do not record or share audio/video.')}</p><div className="live-actions"><button type="button" className="outline" disabled={busy} onClick={()=>void media('audio')}>{t('Test microfoon','Test mic')}</button><button type="button" className="outline" disabled={busy} onClick={()=>void media('video')}>{t('Test camera','Test camera')}</button><button type="button" className="outline" disabled={busy} onClick={()=>void network()}>STUN / TURN</button><button type="button" className="outline" disabled={busy} onClick={stop}>{t('Stop preview','Stop preview')}</button></div><video style={{width:'100%',maxWidth:320,maxHeight:210,display:result.includes(t('Camera toegankelijk','Camera accessible'))?'block':'none'}} ref={video} muted autoPlay playsInline/><p role="status">{result}</p></details>;
}
