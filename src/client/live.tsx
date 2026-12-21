import {MediaDiagnostics} from './diagnostics';
import {LiveNotes} from './notes';
import {useEffect,useRef,useState} from 'react';
import {io,type Socket} from 'socket.io-client';
import {canManage,type Campaign,type LiveMode,type LivePeer,type LiveSession,type RollPage} from '../shared/model';
type Lang='nl'|'en';
type Api=<T>(path:string,method?:string,body?:unknown)=>Promise<T>;
type LiveData={session:LiveSession|null;iceServers:RTCIceServer[];maxPeers:number};
type PeerState={peer:LivePeer;pc:RTCPeerConnection;stream:MediaStream;pending:RTCIceCandidateInit[];chain:Promise<void>};
type Signal={from:string;description?:RTCSessionDescriptionInit;candidate?:RTCIceCandidateInit};
function Media({stream,muted=false,preview=false}:{stream:MediaStream;muted?:boolean;preview?:boolean}){
 const ref=useRef<HTMLVideoElement>(null);
 useEffect(()=>{const video=ref.current;if(video){video.srcObject=stream;void video.play().catch(()=>{});}},[stream]);
 return <video ref={ref} autoPlay playsInline muted={muted} controls={!preview}/>;
}
export function LiveRoom({campaign,lang,refreshKey,api,report,visible,open,go}:{campaign:Campaign;lang:Lang;refreshKey:number;api:Api;report:(e:unknown)=>void;visible:boolean;open:()=>void;go:(page:'dice'|'characters'|'inventory')=>void}){
 const t=(nl:string,en:string)=>lang==='nl'?nl:en;
 const [data,setData]=useState<LiveData|null>(null),[title,setTitle]=useState(''),[mode,setMode]=useState<LiveMode>('hybrid'),[join,setJoin]=useState<'remote'|'table'|null>(null),[connected,setConnected]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[mic,setMic]=useState(false),[cam,setCam]=useState(false),[listen,setListen]=useState(false),[peers,setPeers]=useState<PeerState[]>([]),[rolls,setRolls]=useState<RollPage['items']>([]);
 const connections=useRef(new Map<string,PeerState>()),socket=useRef<Socket|null>(null),local=useRef<MediaStream|null>(null),mediaGeneration=useRef(0),mediaBusy=useRef(false),ice=useRef<RTCIceServer[]>([]);
 const [localStream,setLocalStream]=useState<MediaStream|null>(null);
 const base='/campaigns/'+campaign.id,session=data?.session,sessionId=session?.id;
 const sync=()=>setPeers([...connections.current.values()]);
 function closePeers(){for(const p of connections.current.values())p.pc.close();connections.current.clear();sync();}
 function stopTracks(){mediaGeneration.current++;local.current?.getTracks().forEach(x=>x.stop());local.current=null;setLocalStream(null);setMic(false);setCam(false);}
 useEffect(()=>{let stale=false;void api<LiveData>(base+'/live').then(d=>{if(!stale){ice.current=d.iceServers;setData(d);}}).catch(e=>{if(!stale)report(e);});return()=>{stale=true;};},[base,refreshKey]);
 useEffect(()=>{setJoin(null);},[sessionId]);
 useEffect(()=>{if(!sessionId)return;let stale=false;void api<RollPage>(base+'/rolls').then(d=>{if(!stale)setRolls(d.items.filter(r=>r.visibility==='public'&&Date.parse(r.createdAt)>=Date.parse(session!.startedAt)).slice(0,5));}).catch(()=>{});return()=>{stale=true;};},[base,sessionId,refreshKey]);
 useEffect(()=>{
  if(!sessionId||!join)return;
  if(typeof RTCPeerConnection==='undefined'){setError('WebRTC is not supported on this device.');setJoin(null);return;}
  let gone=false;
  const s=io('/live',{autoConnect:false});socket.current=s;
  local.current=new MediaStream();setLocalStream(local.current);
  function tracks(p:PeerState){return Promise.all(p.pc.getTransceivers().map(trans=>trans.sender.replaceTrack(local.current?.getTracks().find(x=>x.kind===trans.receiver.track.kind)||null)));}
  function peer(p:LivePeer,offer=false){
   const old=connections.current.get(p.id);if(old)return old;
   const pc=new RTCPeerConnection({iceServers:ice.current}),stream=new MediaStream();
   const state:PeerState={peer:p,pc,stream,pending:[],chain:Promise.resolve()};connections.current.set(p.id,state);
   pc.ontrack=e=>{if(!stream.getTracks().some(x=>x.id===e.track.id))stream.addTrack(e.track);sync();};
   pc.onconnectionstatechange=sync;
   pc.onicecandidate=e=>{if(e.candidate)s.emit('signal',{to:p.id,candidate:e.candidate.toJSON()});};
   if(offer){pc.addTransceiver('audio',{direction:'sendrecv'});pc.addTransceiver('video',{direction:'sendrecv'});state.chain=tracks(state).then(async()=>{await pc.setLocalDescription(await pc.createOffer());s.emit('signal',{to:p.id,description:pc.localDescription});}).catch(()=>{if(!gone)setError('Could not establish media connection.');});}
   sync();return state;
  }
  s.on('connect',()=>{
   closePeers();
   s.timeout(10000).emit('join',{campaignId:campaign.id,sessionId,mode:join},(err:Error|null,reply:{error?:string;peers?:LivePeer[]})=>{
    if(gone)return;if(err||reply?.error){setError(reply?.error||'Could not join session');setJoin(null);return;}
    setConnected(true);for(const p of reply.peers||[])peer(p,false);
   });
  });
  // Existing participants initiate offers to newcomers.
  s.on('peer-joined',(p:LivePeer)=>peer(p,true));
  s.on('peer-left',(id:string)=>{connections.current.get(id)?.pc.close();connections.current.delete(id);sync();});
  const waiting=new Map<string,Signal[]>();
  function handleSignal(msg:Signal){
   const p=connections.current.get(msg.from);if(!p){const list=waiting.get(msg.from)||[];if(list.length<100)list.push(msg);waiting.set(msg.from,list);return;}
   p.chain=p.chain.then(async()=>{
    if(msg.description){await p.pc.setRemoteDescription(msg.description);if(msg.description.type==='offer'){await tracks(p);await p.pc.setLocalDescription(await p.pc.createAnswer());s.emit('signal',{to:msg.from,description:p.pc.localDescription});}for(const c of p.pending)await p.pc.addIceCandidate(c);p.pending=[];}
    else if(msg.candidate){if(p.pc.remoteDescription)await p.pc.addIceCandidate(msg.candidate);else p.pending.push(msg.candidate);}
   }).catch(()=>{if(!gone&&connections.current.has(msg.from))setError('Media negotiation failed. Check network settings.');});
  }
  s.on('signal',handleSignal);
  // Queue signals that race ahead of the join acknowledgement.
  const flush=setInterval(()=>{for(const [id,list] of waiting)if(connections.current.has(id)){waiting.delete(id);list.forEach(handleSignal);}},100);
  s.on('disconnect',()=>{setConnected(false);waiting.clear();closePeers();stopTracks();if(!gone){local.current=new MediaStream();setLocalStream(local.current);}});
  s.on('connect_error',(e:Error)=>{setError(e.message);});
  s.on('room-ended',()=>{setJoin(null);setConnected(false);});
  s.connect();
  return()=>{gone=true;clearInterval(flush);s.removeAllListeners();s.disconnect();socket.current=null;closePeers();stopTracks();setConnected(false);};
 },[sessionId,join,campaign.id]);
 async function toggle(kind:'audio'|'video'){
  if(!connected||mediaBusy.current)return;
  mediaBusy.current=true;setError('');
  const generation=mediaGeneration.current;
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error(t('Microfoon en camera vereisen HTTPS.','Microphone and camera require HTTPS.'));
   const stream=local.current;if(!stream)return;
   const existing=stream.getTracks().find(x=>x.kind===kind);
   let track:MediaStreamTrack|null=null;
   if(existing){existing.stop();stream.removeTrack(existing);}
   else{const acquired=await navigator.mediaDevices.getUserMedia({audio:kind==='audio',video:kind==='video'?{width:{ideal:640},height:{ideal:360}}:false});track=acquired.getTracks()[0];if(generation!==mediaGeneration.current||local.current!==stream){acquired.getTracks().forEach(x=>x.stop());return;}stream.addTrack(track);}
   if(kind==='audio')setMic(!!track);else setCam(!!track);
   for(const p of connections.current.values()){const trans=p.pc.getTransceivers().find(x=>x.receiver.track.kind===kind);if(trans)await trans.sender.replaceTrack(track);}
  }catch(e){setError(e instanceof Error?e.message:String(e));}finally{mediaBusy.current=false;}
 }
 async function start(){setBusy(true);setError('');try{await api(base+'/live','POST',{title:title||t('Speelsessie','Play session'),mode});const d=await api<LiveData>(base+'/live');ice.current=d.iceServers;setData(d);}catch(e){report(e);}finally{setBusy(false);}}
 async function end(){if(!session||!confirm(t('Sessie voor iedereen beëindigen?','End the session for everyone?')))return;setBusy(true);try{await api(base+'/live/'+session.id,'DELETE');setJoin(null);const d=await api<LiveData>(base+'/live');ice.current=d.iceServers;setData(d);}catch(e){report(e);}finally{setBusy(false);}}
 if(!visible&&!session)return null;
 return <section className={'panel live-room '+(!visible?'live-compact':'')}><div className="panel-heading"><h2>{session?session.title:t('Speeltafel','Play table')}</h2>{session&&<span className="tag live-badge">● LIVE</span>}{!visible&&<button className="outline" onClick={open}>{t('Naar speeltafel','Open table')} →</button>}</div>
 {error&&<div className="feedback error" role="alert">{error}<button onClick={()=>setError('')}>×</button></div>}
 {visible&&!join&&data&&<MediaDiagnostics lang={lang} iceServers={data.iceServers}/>}
 {!session&&visible&&<>{canManage(campaign.role)?<form onSubmit={e=>{e.preventDefault();void start();}}><label>{t('Sessienaam','Session name')}<input maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/></label><label>{t('Speelwijze','Play mode')}<select value={mode} onChange={e=>setMode(e.target.value as LiveMode)}><option value="hybrid">{t('Hybride (tafel en online)','Hybrid (table and online)')}</option><option value="online">Online</option><option value="table">{t('Fysieke tafel','Physical table')}</option></select></label><button className="primary" disabled={busy||!data}>{t('Start sessie','Start session')}</button></form>:<p>{t('Wacht tot de GM de speeltafel opent.','Wait for the GM to open the table.')}</p>}</>}
 {session&&<><p className="muted">{session.mode==='hybrid'?t('Hybride tafel','Hybrid table'):session.mode==='table'?t('Fysieke tafel','Physical table'):'Online'} · {t('Maximaal','Up to')} {data?.maxPeers} {t('verbonden apparaten','connected devices')}</p>
 {!join?<div className="live-actions"><button className="primary" onClick={()=>{setListen(false);setJoin('table');}}>{t('Aan tafel deelnemen','Join at table')}</button><button className="outline" onClick={()=>{setListen(true);setJoin('remote');}}>{t('Op afstand deelnemen','Join remotely')}</button></div>:<><div className="live-actions"><span className="tag">{connected?t('Verbonden','Connected'):t('Verbinden…','Connecting…')}</span><button className="outline" disabled={!connected} onClick={()=>void toggle('audio')}>{mic?'🎙 '+t('Mic uit','Mic off'):'🎙 '+t('Mic aan','Mic on')}</button><button className="outline" disabled={!connected} onClick={()=>void toggle('video')}>{cam?'▣ '+t('Camera uit','Camera off'):'▣ '+t('Camera aan','Camera on')}</button><button className="outline" onClick={()=>setListen(v=>!v)}>{listen?t('Geluid uit','Speaker off'):t('Geluid aan','Speaker on')}</button><button className="outline" onClick={()=>setJoin(null)}>{t('Verlaat gesprek','Leave call')}</button></div><div className="live-media"><article className="media-tile">{localStream&&<Media stream={localStream} muted preview/>}<small>{t('Jij','You')} · {join==='table'?t('Tafel','Table'):t('Online','Remote')}</small></article>{peers.map(p=><article className="media-tile" key={p.peer.id}><Media stream={p.stream} muted={!listen}/><small>{p.peer.name} · {p.peer.mode==='table'?t('Tafel','Table'):t('Online','Remote')} · {p.pc.connectionState}</small></article>)}</div></>}
 {session&&<LiveNotes key={session.id+':'+campaign.role} campaign={campaign} sessionId={session.id} lang={lang} refreshKey={refreshKey} api={api} report={report} visible={visible} remoteStreams={peers.map(p=>p.stream)} peerSignature={peers.map(p=>p.peer.id+':'+p.stream.getAudioTracks().map(t=>t.id).join(',')).sort().join('|')}/>}
 {visible&&<><p className="muted">{t('Microfoon en camera staan standaard uit. Aan dezelfde fysieke tafel: gebruik bij voorkeur één apparaat voor geluid om echo te voorkomen.','Microphone and camera start off. At the same physical table, use one audio device to avoid echo.')}</p><div className="live-actions"><button className="outline" onClick={()=>go('dice')}>◇ {t('Dobbelstenen / fysieke worp','Dice / physical roll')}</button><button className="outline" onClick={()=>go('characters')}>♟ {t('Personages','Characters')}</button><button className="outline" onClick={()=>go('inventory')}>▣ {t('Inventaris','Inventory')}</button></div><h3>{t('Laatste openbare worpen','Latest public rolls')}</h3>{rolls.length?rolls.map(r=><div className="member" key={r.id}><div><strong>{r.characterName||r.actor}</strong><small>{r.kind==='narrative'?t('Historische symboolworp','Archived symbol roll'):r.formula} · {r.kind==='numeric'?r.total:r.check==='force'?t('Historische symbolen','Archived symbols')+' '+r.counts.light+'/'+r.counts.dark:t('Succes','Success')+' '+r.netSuccess+' · '+t('Voordeel','Advantage')+' '+r.netAdvantage+(r.counts.triumph?' · '+t('Uitzonderlijk succes','Exceptional success')+' '+r.counts.triumph:'')+(r.counts.despair?' · '+t('Ernstige tegenslag','Major setback')+' '+r.counts.despair:'')} · {r.source==='manual'?t('Fysiek','Physical'):t('Digitaal','Digital')}</small></div></div>):<p className="muted">{t('Nog geen openbare worpen.','No public rolls yet.')}</p>}{canManage(campaign.role)&&<button className="outline" disabled={busy} onClick={()=>void end()}>{t('Sessie beëindigen','End session')}</button>}</>}
 </>}
 </section>;
}
