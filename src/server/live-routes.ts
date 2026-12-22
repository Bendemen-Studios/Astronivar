import type {Express,Request,Response,NextFunction} from 'express';
import type {Server,Socket} from 'socket.io';
import {randomUUID,createHmac} from 'node:crypto';
import {z} from 'zod';
import {pool} from './db.js';
import {canManage,type Campaign,type User,type LiveSession,type LivePeer} from '../shared/model.js';
type Context={requireUser:(r:Request)=>Promise<User>;auth:(cookie?:string)=>Promise<User|null>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string)=>Promise<void>;fail:(status:number,message:string)=>never};
const startSchema=z.object({title:z.string().trim().min(1).max(120),mode:z.enum(['online','hybrid','table'])});
const joinSchema=z.object({campaignId:z.string().uuid(),sessionId:z.string().uuid(),mode:z.enum(['remote','table'])});
const signalSchema=z.object({to:z.string().max(100),description:z.object({type:z.enum(['offer','answer']),sdp:z.string().max(100000)}).optional(),candidate:z.object({candidate:z.string().max(4096),sdpMid:z.string().nullable().optional(),sdpMLineIndex:z.number().int().nullable().optional(),usernameFragment:z.string().nullable().optional()}).optional()}).refine(x=>!!x.description!==!!x.candidate);
const maxPeers=8;
const recordingPeers=new Map<string,{sessionId:string;userId:string}>();
export function liveRecordingParticipants(sessionId:string){return [...recordingPeers.values()].filter(p=>p.sessionId===sessionId).map(p=>p.userId);}
async function active(campaignId:string):Promise<LiveSession|null>{
 const rows=await pool.query('SELECT id,title,mode,started_at,started_by FROM live_sessions WHERE active_campaign=?',[campaignId]);
 const r=rows[0];return r?{id:r.id,title:r.title,mode:r.mode,startedAt:r.started_at,startedBy:r.started_by}:null;
}
export function registerLiveRoutes(app:Express,io:Server,ctx:Context){
 const route=(fn:(r:Request,s:Response)=>Promise<void>)=>(r:Request,s:Response,n:NextFunction)=>void fn(r,s).catch(n);
 const ns=io.of('/live');
 const peers=new Map<string,Map<string,LivePeer>>();
 type Member={campaignId:string;sessionId:string;peer:LivePeer};
 const memberships=new Map<string,Member>();
 function leave(socket:Socket){
  const m=memberships.get(socket.id);if(!m)return;
  recordingPeers.delete(socket.id);memberships.delete(socket.id);const room=peers.get(m.sessionId);room?.delete(socket.id);
  if(!room?.size)peers.delete(m.sessionId);
  else for(const id of room.keys())ns.to(id).emit('peer-left',socket.id);
 }
 function endRoom(id:string){for(const sid of [...(peers.get(id)?.keys()||[])]){const s=ns.sockets.get(sid);if(s){s.emit('room-ended');leave(s);s.disconnect();}}}
 async function authorize(socket:Socket,m:Member){
  const u=await ctx.auth(socket.handshake.headers.cookie);if(!u)throw Error('Login required');
  await ctx.campaign(u,m.campaignId);if((await active(m.campaignId))?.id!==m.sessionId)throw Error('Session ended');
 }
 app.get('/api/campaigns/:id/live',route(async(req,res)=>{
  const u=await ctx.requireUser(req);const c=await ctx.campaign(u,req.params.id);
  const iceServers:Array<{urls:string;username?:string;credential?:string}>=[];
  if(process.env.LIVE_STUN_URL)iceServers.push({urls:process.env.LIVE_STUN_URL});
  if(process.env.LIVE_TURN_URL&&process.env.LIVE_TURN_SECRET){const username=Math.floor(Date.now()/1000+12*60*60)+':'+u.id;const credential=createHmac('sha1',process.env.LIVE_TURN_SECRET).update(username).digest('base64');iceServers.push({urls:process.env.LIVE_TURN_URL,username,credential});}
  res.json({session:await active(c.id),iceServers,maxPeers});
 }));
 app.post('/api/campaigns/:id/live',route(async(req,res)=>{
  const u=await ctx.requireUser(req),c=await ctx.campaign(u,req.params.id);if(!canManage(c.role))ctx.fail(403,'Insufficient permissions');
  const body=startSchema.parse(req.body);if(await active(c.id))ctx.fail(409,'A session is already active');
  try{await pool.query('INSERT INTO live_sessions(id,campaign_id,title,mode,started_by) VALUES(?,?,?,?,?)',[randomUUID(),c.id,body.title,body.mode,u.id]);}
  catch(e:any){if(e.code==='ER_DUP_ENTRY')ctx.fail(409,'A session is already active');throw e;}
  await ctx.notify(c.id);res.status(201).json(await active(c.id));
 }));
 app.delete('/api/campaigns/:id/live/:sessionId',route(async(req,res)=>{
  const u=await ctx.requireUser(req),c=await ctx.campaign(u,req.params.id);if(!canManage(c.role))ctx.fail(403,'Insufficient permissions');
  const conn=await pool.getConnection();let ended=false;
  try{await conn.beginTransaction();const rows=await conn.query('SELECT id FROM live_sessions WHERE campaign_id=? AND id=? AND ended_at IS NULL FOR UPDATE',[c.id,req.params.sessionId]);
   if(rows.length){const notes=await conn.query('SELECT recording_until>UTC_TIMESTAMP() AS leased FROM session_notes WHERE session_id=? FOR UPDATE',[req.params.sessionId]);if(notes[0]?.leased)ctx.fail(409,'Stop the AI note taker and finish processing before ending the session');
    await conn.query('UPDATE live_sessions SET ended_at=UTC_TIMESTAMP() WHERE campaign_id=? AND id=?',[c.id,req.params.sessionId]);ended=true;}await conn.commit();
  }catch(e){await conn.rollback();throw e;}finally{conn.release();}
  if(ended)endRoom(req.params.sessionId);await ctx.notify(c.id);res.json({ok:true});
 }));
 ns.use(async(socket,next)=>{try{if(!await ctx.auth(socket.handshake.headers.cookie))return next(new Error('Unauthorized'));next();}catch{next(new Error('Unavailable'));}});
 ns.on('connection',socket=>{
  let joining=false,windowStart=Date.now(),count=0;
  socket.on('join',async(raw:unknown,ack:unknown)=>{
   const reply=typeof ack==='function'?ack as (v:unknown)=>void:()=>{};
   if(joining||memberships.has(socket.id))return reply({error:'Already joining'});
   joining=true;
   try{
    const b=joinSchema.parse(raw),u=await ctx.auth(socket.handshake.headers.cookie);if(!u)throw Error('Login required');
    await ctx.campaign(u,b.campaignId);if((await active(b.campaignId))?.id!==b.sessionId)throw Error('Session ended');
    if(!socket.connected)return;
    if((peers.get(b.sessionId)?.size||0)>=maxPeers)throw Error('Room is full');
    const peer:LivePeer={id:socket.id,name:u.name,mode:b.mode};
    recordingPeers.set(socket.id,{sessionId:b.sessionId,userId:u.id});
    try{await pool.query("UPDATE session_notes SET recording_id=NULL,recording_owner=NULL,recording_until=NULL WHERE session_id=? AND recording_until>UTC_TIMESTAMP()",[b.sessionId]);}catch(e){recordingPeers.delete(socket.id);throw e;}
    if(!socket.connected){recordingPeers.delete(socket.id);return;}
    const room=peers.get(b.sessionId)||new Map<string,LivePeer>();if(room.size>=maxPeers){recordingPeers.delete(socket.id);throw Error('Room is full');}
    const existing=[...room.values()];room.set(socket.id,peer);peers.set(b.sessionId,room);memberships.set(socket.id,{campaignId:b.campaignId,sessionId:b.sessionId,peer});
    reply({peers:existing});for(const p of existing)ns.to(p.id).emit('peer-joined',peer);
   }catch(e){reply({error:e instanceof z.ZodError?'Invalid join':e instanceof Error?e.message:'Could not join'});}finally{joining=false;}
  });
  socket.on('signal',async(raw:unknown)=>{
   if(Date.now()-windowStart>10000){windowStart=Date.now();count=0;}if(++count>200)return;
   const m=memberships.get(socket.id);if(!m)return;
   const v=signalSchema.safeParse(raw);if(!v.success)return;
   try{await authorize(socket,m);const target=memberships.get(v.data.to);if(target?.sessionId!==m.sessionId||!memberships.has(socket.id))return;await authorize(ns.sockets.get(v.data.to)!,target);if(memberships.get(v.data.to)!==target||memberships.get(socket.id)!==m)return;ns.to(v.data.to).emit('signal',{from:socket.id,description:v.data.description,candidate:v.data.candidate});}catch{ /* no signaling on lost permissions */ }
  });
  socket.on('disconnect',()=>leave(socket));
  const timer=setInterval(()=>{const m=memberships.get(socket.id);if(m)void authorize(socket,m).catch(()=>{socket.emit('room-ended');socket.disconnect();});},15000);
  timer.unref();socket.once('disconnect',()=>clearInterval(timer));
 });
}
