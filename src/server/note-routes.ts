import express,{type Express,type Request,type Response,type NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {pool} from './db.js';
import {canManage,type Campaign,type User} from '../shared/model.js';
import {NOTE_MAX_AUDIO,NOTE_MAX_CHUNK,NOTE_MAX_CHUNKS,NOTE_MAX_TRANSCRIPT,NOTE_MAX_DRAFT,type NoteData} from '../shared/notes.js';
import {liveRecordingParticipants} from './live-routes.js';
import {consentStatus,redactCampaignNotes,campaignNoteIdentities,redactNotes} from './note-privacy.js';
import {AssetError} from './asset-rules.js';
import {getNoteProvider,noteLimits,isAudioMime,transcribeAudio,summarizeTranscript} from './note-ai.js';
type Context={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string,privateToGm?:boolean)=>Promise<void>;fail:(status:number,message:string)=>never};
const path='/api/campaigns/:id/notes/:sessionId',uuid=z.string().uuid(),langSchema=z.enum(['nl','en']);
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
const query=(sql:string,p:unknown[]=[])=>pool.query(sql,p);
const inflight=new Set<string>();
async function tx<T>(c:string,id:string,fn:(conn:PoolConnection,session:any,note:any)=>Promise<T>):Promise<T>{
 const conn=await pool.getConnection();try{await conn.beginTransaction();
  const sessions=await conn.query('SELECT id,ended_at,started_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 YEAR) AS retained FROM live_sessions WHERE campaign_id=? AND id=? FOR UPDATE',[c,id]);if(!sessions.length)throw new AssetError(404,'Session not found');if(!sessions[0].retained)throw new AssetError(410,'Notes retention period has expired');
  await conn.query('INSERT IGNORE INTO session_notes(session_id) VALUES (?)',[id]);
  const notes=await conn.query('SELECT *,recording_until>UTC_TIMESTAMP() AS leased FROM session_notes WHERE session_id=? FOR UPDATE',[id]);
  const result=await fn(conn,sessions[0],notes[0]);await conn.commit();return result;
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
function requireLease(s:any,n:any,uid:string,token:string){if(s.ended_at||!n.leased||n.recording_id!==token||n.recording_owner!==uid)throw new AssetError(409,'Recording lease expired or unavailable');}
async function consentFor(db:{query:(sql:string,p:unknown[])=>Promise<any>},id:string,uid:string){
 const rows=await db.query('SELECT user_id FROM note_recording_consent WHERE session_id=? AND granted=TRUE',[id]);
 const granted=rows.map((r:any)=>String(r.user_id));
 return {...consentStatus([uid,...liveRecordingParticipants(id)],granted),mine:granted.includes(uid)};
}
async function requireConsent(db:PoolConnection,id:string,uid:string){
 if(!(await consentFor(db,id,uid)).ready)throw new AssetError(409,'All connected participants must consent before recording');
}
async function checkCapacity(conn:PoolConnection,id:string,extra:number){
 const rows=await conn.query('SELECT COUNT(*) AS n,COALESCE(SUM(CHAR_LENGTH(transcript)),0) AS chars FROM note_chunks WHERE session_id=?',[id]);
 if(Number(rows[0].n)>=NOTE_MAX_CHUNKS||Number(rows[0].chars)+extra>NOTE_MAX_TRANSCRIPT)throw new AssetError(409,'Transcript limit reached');
}
async function reserveQuota(){
 const conn=await pool.getConnection();try{await conn.beginTransaction();
  await conn.query('INSERT IGNORE INTO note_quota(id,day_key,day_count,minute_key,minute_count) VALUES (1,UTC_DATE(),0,FLOOR(UNIX_TIMESTAMP()/60),0)');
  const rows=await conn.query('SELECT day_count,minute_count,day_key=UTC_DATE() AS same_day,minute_key=FLOOR(UNIX_TIMESTAMP()/60) AS same_minute FROM note_quota WHERE id=1 FOR UPDATE');
  const r=rows[0],day=r.same_day?Number(r.day_count):0,minute=r.same_minute?Number(r.minute_count):0,limits=noteLimits();
  if(day>=limits.perDay||minute>=limits.perMinute)throw new AssetError(429,'Local AI request limit reached; retry manually later');
  await conn.query('UPDATE note_quota SET day_key=UTC_DATE(),day_count=?,minute_key=FLOOR(UNIX_TIMESTAMP()/60),minute_count=? WHERE id=1',[day+1,minute+1]);await conn.commit();
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
async function aiJob<T>(id:string,fn:()=>Promise<T>){
 if(!getNoteProvider())throw new AssetError(503,'Ollama not configured');
 if(inflight.has(id)||inflight.size>=2)throw new AssetError(409,'AI is busy; retry manually later');
 inflight.add(id);try{await reserveQuota();return await fn();}finally{inflight.delete(id);}
}
export function registerNoteRoutes(app:Express,ctx:Context){
 async function guard(req:Request,gm=true){const u=await ctx.requireUser(req),c=await ctx.campaign(u,req.params.id),id=uuid.parse(req.params.sessionId);if(gm&&!canManage(c.role))ctx.fail(403,'Insufficient permissions');return {u,c,id};}
 app.get(path,route(async(req,res)=>{
  const {u,c,id}=await guard(req,false),gm=canManage(c.role);
  const rows=await query('SELECT s.ended_at,s.started_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 YEAR) AS retained,n.revision,n.draft,n.recording_until>UTC_TIMESTAMP() AS leased,r.revision AS report_revision,r.published FROM live_sessions s LEFT JOIN session_notes n ON s.id=n.session_id LEFT JOIN session_reports r ON s.id=r.session_id WHERE s.id=? AND s.campaign_id=?',[id,c.id]);if(!rows.length)ctx.fail(404,'Session not found');
  const r=rows[0],provider=getNoteProvider();
  const consent=await consentFor(pool,id,u.id);
  const chunks=gm&&r.retained?await query('SELECT id,source,transcript,created_at FROM note_chunks WHERE session_id=? ORDER BY seq',[id]):[];
  if(gm&&r.retained){const db=await pool.getConnection();try{const ids=await campaignNoteIdentities(db,c.id);for(const chunk of chunks)chunk.transcript=redactNotes(chunk.transcript,ids);r.draft=redactNotes(r.draft??'',ids);}finally{db.release();}}
  const result:NoteData={expired:!r.retained,consentGiven:consent.mine,consentReady:consent.ready,consentRequired:consent.required,consentGranted:consent.granted,enabled:!!provider,recordingEnabled:!!provider&&process.env.ENABLE_AUDIO_NOTETAKER!=='false',provider:gm?provider:null,recording:!r.ended_at&&!!r.leased,active:!r.ended_at,revision:gm?Number(r.revision??0):0,draft:gm&&r.retained?r.draft??'':'',chunks:chunks.map((x:any)=>({id:x.id,source:x.source,text:x.transcript,createdAt:x.created_at})),reportRevision:gm?Number(r.report_revision??0):0,reportExists:gm&&r.report_revision!=null,reportPublished:gm&&!!r.published};res.json(result);
 }));
 app.post(path+'/consent',route(async(req,res)=>{
  const {u,c,id}=await guard(req,false),{granted}=z.object({granted:z.boolean()}).strict().parse(req.body);
  await tx(c.id,id,async(conn,s,n)=>{
   if(s.ended_at&&granted)ctx.fail(409,'Session ended');
   const [prior]=await conn.query('SELECT granted FROM note_recording_consent WHERE session_id=? AND user_id=?',[id,u.id]);
   await conn.query('INSERT INTO note_recording_consent(session_id,user_id,granted) VALUES(?,?,?) ON DUPLICATE KEY UPDATE granted=VALUES(granted),updated_at=CURRENT_TIMESTAMP',[id,u.id,granted]);
   if(!granted){
    await conn.query('UPDATE session_notes SET recording_id=NULL,recording_owner=NULL,recording_until=NULL WHERE session_id=?',[id]);
    if(prior?.granted){
     await conn.query("DELETE FROM note_chunks WHERE session_id=? AND source='audio'",[id]);
     await conn.query("UPDATE session_notes SET draft='',revision=revision+1 WHERE session_id=?",[id]);
     await conn.query('DELETE r FROM session_reports r JOIN note_report_origin o ON o.session_id=r.session_id WHERE r.session_id=?',[id]);
     await conn.query('DELETE FROM note_report_origin WHERE session_id=?',[id]);
    }
   }
  });await ctx.notify(c.id);res.json({ok:true});
 }));
 app.post(path+'/start',route(async(req,res)=>{
  const {u,c,id}=await guard(req);z.object({consent:z.literal(true)}).strict().parse(req.body);if(process.env.ENABLE_AUDIO_NOTETAKER==='false')ctx.fail(403,'Audio recording is disabled');if(!getNoteProvider())ctx.fail(503,'Ollama not configured');
  const token=randomUUID();await tx(c.id,id,async(conn,s,n)=>{
   if(s.ended_at||n.leased)ctx.fail(409,'Session ended or recording already active');
   await requireConsent(conn,id,u.id);await checkCapacity(conn,id,NOTE_MAX_CHUNK);
   await conn.query('INSERT INTO note_recording_runs(id,session_id,gm_id) VALUES(?,?,?)',[token,id,u.id]);
   await conn.query('UPDATE session_notes SET recording_id=?,recording_owner=?,recording_until=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 180 SECOND) WHERE session_id=?',[token,u.id,id]);
  });await ctx.notify(c.id);res.status(201).json({token});
 }));
 app.post(path+'/heartbeat',route(async(req,res)=>{
  const {u,c,id}=await guard(req),{token}=z.object({token:uuid}).strict().parse(req.body);if(process.env.ENABLE_AUDIO_NOTETAKER==='false')ctx.fail(403,'Audio recording is disabled');
  await tx(c.id,id,async(conn,s,n)=>{requireLease(s,n,u.id,token);await requireConsent(conn,id,u.id);await conn.query('UPDATE session_notes SET recording_until=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 180 SECOND) WHERE session_id=?',[id]);});res.json({ok:true});
 }));
 app.post(path+'/stop',route(async(req,res)=>{
  const {u,c,id}=await guard(req),{token}=z.object({token:uuid}).strict().parse(req.body);
  await tx(c.id,id,async(conn,_s,n)=>{if(n.recording_id===token&&n.recording_owner===u.id)await conn.query('UPDATE session_notes SET recording_id=NULL,recording_owner=NULL,recording_until=NULL WHERE session_id=?',[id]);});
  await ctx.notify(c.id);res.json({ok:true});
 }));
 // Authentication and role check before allocating the audio body.
 const audioGuard=(req:Request,_res:Response,next:NextFunction)=>void guard(req).then(()=>{if(process.env.ENABLE_AUDIO_NOTETAKER==='false')throw new AssetError(403,'Audio recording is disabled');}).then(()=>next(),next);
 app.post(path+'/audio',audioGuard,express.raw({type:req=>isAudioMime(String(req.headers['content-type']||'')),limit:NOTE_MAX_AUDIO}),route(async(req,res)=>{
  const {u,c,id}=await guard(req),token=uuid.parse(req.get('x-recording-id')),chunkId=uuid.parse(req.get('x-chunk-id')),lang=langSchema.parse(req.get('x-note-language')),mime=String(req.headers['content-type']||'');
  if(!Buffer.isBuffer(req.body)||!req.body.length||!isAudioMime(mime))ctx.fail(415,'Unsupported or empty audio');
  const old=await tx(c.id,id,async(conn,s,n)=>{requireLease(s,n,u.id,token);await requireConsent(conn,id,u.id);const rows=await conn.query('SELECT id FROM note_chunks WHERE session_id=? AND id=?',[id,chunkId]);if(rows.length)return true;await checkCapacity(conn,id,NOTE_MAX_CHUNK);return false;});
  if(old){res.json({id:chunkId,duplicate:true});return;}
  await aiJob(id,async()=>{
   const text=await transcribeAudio(req.body,mime,lang);
   // Re-check authorization and lease after the external operation.
   const actor=await ctx.requireUser(req),current=await ctx.campaign(actor,c.id);if(!canManage(current.role))ctx.fail(403,'Insufficient permissions');
   await tx(c.id,id,async(conn,s,n)=>{requireLease(s,n,u.id,token);await requireConsent(conn,id,u.id);const clean=await redactCampaignNotes(conn,c.id,text);await checkCapacity(conn,id,clean.length);
    await conn.query("INSERT INTO note_chunks(session_id,id,source,transcript,actor_id) VALUES (?,?,'audio',?,?)",[id,chunkId,clean,u.id]);await conn.query('UPDATE session_notes SET revision=revision+1 WHERE session_id=?',[id]);});
  });await ctx.notify(c.id,true);res.status(201).json({id:chunkId});
 }));
 app.post(path+'/chunks',route(async(req,res)=>{
  const {u,c,id}=await guard(req),b=z.object({id:uuid,text:z.string().trim().min(1).max(NOTE_MAX_CHUNK)}).strict().parse(req.body);
  await tx(c.id,id,async(conn)=>{const clean=await redactCampaignNotes(conn,c.id,b.text);const old=await conn.query('SELECT transcript FROM note_chunks WHERE session_id=? AND id=?',[id,b.id]);if(old.length){if(old[0].transcript!==clean)ctx.fail(409,'Chunk ID conflict');return;}await checkCapacity(conn,id,clean.length);await conn.query("INSERT INTO note_chunks(session_id,id,source,transcript,actor_id) VALUES (?,?,'manual',?,?)",[id,b.id,clean,u.id]);await conn.query('UPDATE session_notes SET revision=revision+1 WHERE session_id=?',[id]);});await ctx.notify(c.id,true);res.status(201).json({id:b.id});
 }));
 app.delete(path+'/chunks/:chunkId',route(async(req,res)=>{
  const {c,id}=await guard(req),chunkId=uuid.parse(req.params.chunkId);
  await tx(c.id,id,async(conn)=>{const r=await conn.query('DELETE FROM note_chunks WHERE session_id=? AND id=?',[id,chunkId]);if(r.affectedRows)await conn.query('UPDATE session_notes SET revision=revision+1 WHERE session_id=?',[id]);});await ctx.notify(c.id,true);res.json({ok:true});
 }));
 app.post(path+'/summarize',route(async(req,res)=>{
  const {c,id}=await guard(req),b=z.object({lang:langSchema,revision:z.number().int().nonnegative(),consent:z.literal(true)}).strict().parse(req.body);
  const transcript=await tx(c.id,id,async(conn,_s,n)=>{
   if(Number(n.revision)!==b.revision)ctx.fail(409,'Notes changed; reload');if(n.leased)ctx.fail(409,'Stop recording before summarizing');
   const chunks=await conn.query('SELECT transcript FROM note_chunks WHERE session_id=? ORDER BY seq',[id]);const joined=chunks.map((x:any)=>x.transcript).join('\n\n');if(!joined.trim())ctx.fail(400,'No transcript');return redactCampaignNotes(conn,c.id,joined);
  });
  let result=await aiJob(id,()=>summarizeTranscript(transcript,b.lang,fetch,process.env,reserveQuota));
  const actor=await ctx.requireUser(req),current=await ctx.campaign(actor,c.id);if(!canManage(current.role))ctx.fail(403,'Insufficient permissions');
  await tx(c.id,id,async(conn,_s,n)=>{if(Number(n.revision)!==b.revision)ctx.fail(409,'Notes changed; reload');result=await redactCampaignNotes(conn,c.id,result);await conn.query('UPDATE session_notes SET draft=?,revision=revision+1 WHERE session_id=?',[result,id]);});
  await ctx.notify(c.id,true);res.json({draft:result});
 }));
 app.put(path+'/draft',route(async(req,res)=>{
  const {c,id}=await guard(req),b=z.object({revision:z.number().int().nonnegative(),draft:z.string().max(NOTE_MAX_DRAFT)}).strict().parse(req.body);
  await tx(c.id,id,async(conn,_s,n)=>{if(Number(n.revision)!==b.revision)ctx.fail(409,'Notes changed; reload');await conn.query('UPDATE session_notes SET draft=?,revision=revision+1 WHERE session_id=?',[await redactCampaignNotes(conn,c.id,b.draft),id]);});await ctx.notify(c.id,true);res.json({ok:true});
 }));
 app.post(path+'/report',route(async(req,res)=>{
  const {c,id}=await guard(req),b=z.object({revision:z.number().int().nonnegative(),reportRevision:z.number().int().nonnegative()}).strict().parse(req.body);
  await tx(c.id,id,async(conn,_s,n)=>{
   if(Number(n.revision)!==b.revision||!n.draft.trim())ctx.fail(409,'Draft missing or changed; reload');
   const rows=await conn.query('SELECT revision,published FROM session_reports WHERE session_id=? FOR UPDATE',[id]);if(Number(rows[0]?.revision??0)!==b.reportRevision)ctx.fail(409,'Report changed; reload');
   if(rows[0]?.published)ctx.fail(409,'Published report must be edited in History');
   const clean=await redactCampaignNotes(conn,c.id,n.draft);
   if(rows.length)await conn.query('UPDATE session_reports SET summary=?,revision=revision+1 WHERE session_id=?',[clean,id]);
   else await conn.query("INSERT INTO session_reports(session_id,summary,gm_notes,published) VALUES (?,?,'',FALSE)",[id,clean]);
   await conn.query("INSERT IGNORE INTO note_report_origin(session_id) VALUES (?)",[id]);
  });await ctx.notify(c.id,true);res.json({ok:true});
 }));
 app.delete(path,route(async(req,res)=>{
  const {c,id}=await guard(req);
  await tx(c.id,id,async(conn,_s,n)=>{if(n.leased||inflight.has(id))ctx.fail(409,'Stop recording and wait for AI before deleting');await conn.query('DELETE FROM note_chunks WHERE session_id=?',[id]);await conn.query("UPDATE session_notes SET draft='',revision=revision+1 WHERE session_id=?",[id]);});await ctx.notify(c.id,true);res.json({ok:true});
 }));
}
