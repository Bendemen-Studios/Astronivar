import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {z} from 'zod';
import {pool} from './db.js';
import {AssetError} from './asset-rules.js';
import {getNoteProvider} from './note-ai.js';
import {eventRoles,legacyRelationships,type EventWindow,type EventState,type EventAction,type CommunityEventView} from '../shared/community-event.js';
import {eventSchedule,eventDay,fallbackEvent,fallbackScene,rollEvent,settleChapter,canAct,registrationStart,registrationOpen,featuredWindow} from './community-event-rules.js';
import {generateOpening,generateScene,generateOutcome} from './community-event-ai.js';
import type {User} from '../shared/model.js';
const parse=<T>(v:any):T=>typeof v==='string'?JSON.parse(v):v;
const windowOf=(r:any):EventWindow=>({key:r.event_key,startsAt:Number(r.starts_ms),endsAt:Number(r.ends_ms),registrationOpensAt:registrationStart(Number(r.starts_ms))});
const need=(ok:unknown,message:string,status=409)=>{if(!ok)throw new AssetError(status,message);};
const keySchema=z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
async function counts(db:PoolConnection|typeof pool,key:string,day:number){
 const rows=await db.query('SELECT choice_no,COUNT(*) AS n,SUM(passed) AS successes FROM community_event_actions WHERE event_key=? AND chapter_no=? GROUP BY choice_no',[key,day]),votes=[0,0,0],successes=[0,0,0];
 for(const r of rows){votes[Number(r.choice_no)]=Number(r.n);successes[Number(r.choice_no)]=Number(r.successes);}
 return {votes,successes};
}
async function advance(db:PoolConnection,row:any,now:number){
 const window=windowOf(row),state=parse<EventState>(row.payload),day=eventDay(window,now);
 if(row.finished)return;
 if(state.chapter&&now>=state.chapter.closesAt){
  // Wait for any pre-deadline actions to commit before taking the immutable tally.
  await db.beginTransaction();let tally;try{await db.query('SELECT event_key FROM community_events WHERE event_key=? FOR UPDATE',[window.key]);tally=await counts(db,window.key,state.chapter.day);await db.commit();}catch(e){await db.rollback();throw e;}
  const result=settleChapter(state.chapter,tally.votes,tally.successes);
  const ai=await generateOutcome(state,result,now>=window.endsAt);if(ai){result.outcome=ai.outcome;result.source='ollama';}
  state.history.push(result);state.chapter=null;
 }
 if(now>=window.endsAt){
  state.finale=state.history.at(-1)?.outcome??'The public expedition has closed. No further actions are accepted.';
  await db.query('UPDATE community_events SET payload=?,finished=TRUE WHERE event_key=?',[JSON.stringify(state),window.key]);return;
 }
 if(day&&!state.chapter){
  const ai=await generateScene(state,day.day);
  state.chapter={...(ai??fallbackScene(state,day.day)),...day,source:ai?'ollama':'rules'};
  await db.query('UPDATE community_events SET payload=? WHERE event_key=?',[JSON.stringify(state),window.key]);
 }
}
// A server-wide named lock prevents two workers from generating competing stories.
let running=false;
export async function communityTick(now=Date.now()){
 if(running)return;running=true;let db:PoolConnection|undefined,locked=false;
 try{
  db=await pool.getConnection();const [lock]=await db.query("SELECT GET_LOCK(CONCAT(DATABASE(), ':community_events'),0) AS acquired");locked=Number(lock.acquired)===1;if(!locked)return;
  const expired=await db.query('SELECT * FROM community_events WHERE finished=FALSE AND ends_ms<=? ORDER BY ends_ms LIMIT 5',[now]);
  for(const row of expired)await advance(db,row,now);
  const window=featuredWindow(eventSchedule(now),now),day=eventDay(window,now);if(!day&&!registrationOpen(window,now))return;
  const [existing]=await db.query('SELECT * FROM community_events WHERE event_key=?',[window.key]);
  if(existing){await advance(db,existing,now);return;}
  const state=fallbackEvent(window.key),opening=await generateOpening(window.key);
  if(opening){state.title=opening.title;state.premise=opening.premise;state.source='ollama';}
  if(day){const scene=await generateScene(state,day.day);
  state.chapter={...(scene??fallbackScene(state,day.day)),...day,source:scene?'ollama':'rules'};}
  await db.query('INSERT IGNORE INTO community_events(event_key,starts_ms,ends_ms,payload) VALUES(?,?,?,?)',[window.key,window.startsAt,window.endsAt,JSON.stringify(state)]);
 }catch(e){console.error('Community event scheduler failed',e);}
 finally{try{if(db&&locked)await db.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':community_events'))");}catch(e){console.error('Community event lock release failed',e);db?.destroy();db=undefined;}finally{db?.release();running=false;}}
}
export function startCommunityEvents(){void communityTick();setInterval(()=>void communityTick(),30000).unref();}
async function eventTransaction<T>(key:string,work:(db:PoolConnection,row:any)=>Promise<T>){
 const db=await pool.getConnection();try{await db.beginTransaction();const [row]=await db.query('SELECT * FROM community_events WHERE event_key=? FOR UPDATE',[key]);need(row,'Event not found',404);const result=await work(db,row);await db.commit();return result;}catch(e){await db.rollback();throw e;}finally{db.release();}
}
export function registerCommunityEvents(app:Express,ctx:{requireUser:(req:Request)=>Promise<User>}){
 const path='/api/community-event';
 app.get(path+'/public',route(async(_req,res)=>{
  const now=Date.now(),schedule=eventSchedule(now),featured=featuredWindow(schedule,now);const [row]=await pool.query('SELECT event_key,payload FROM community_events WHERE event_key=?',[featured.key]);
  res.json({...schedule,featured,title:row?parse<EventState>(row.payload).title:null});
 }));
 app.get(path,route(async(req,res)=>{
  const u=await ctx.requireUser(req),now=Date.now(),schedule=eventSchedule(now),featured=featuredWindow(schedule,now),key=req.query.key===undefined?featured.key:keySchema.parse(req.query.key);
  const [row]=await pool.query('SELECT * FROM community_events WHERE event_key=?',[key]);
  const archived=await pool.query('SELECT * FROM community_events WHERE finished=TRUE ORDER BY starts_ms DESC LIMIT 12');
  const archives=archived.map((r:any)=>{const s=parse<EventState>(r.payload);return {...windowOf(r),title:s.title,finale:s.finale};});
  const result:CommunityEventView={...schedule,featured,event:null,archives,configured:!!getNoteProvider()};
  if(row){
   const state=parse<EventState>(row.payload),window=windowOf(row),[p]=await pool.query('SELECT avatar_name AS name,avatar_role AS role FROM community_event_players WHERE event_key=? AND user_id=?',[key,u.id]);
   const [participants]=await pool.query('SELECT COUNT(*) AS n FROM community_event_players WHERE event_key=?',[key]);
   const day=state.chapter?.day??state.history.at(-1)?.day??1;
   const rows=await pool.query('SELECT p.avatar_name AS name,p.avatar_role AS role,a.choice_no AS choice,a.die,a.bonus,a.passed,a.note FROM community_event_actions a JOIN community_event_players p ON p.event_key=a.event_key AND p.user_id=a.user_id WHERE a.event_key=? AND a.chapter_no=? ORDER BY a.created_ms DESC LIMIT 30',[key,day]);
   const [mine]=await pool.query('SELECT p.avatar_name AS name,p.avatar_role AS role,a.choice_no AS choice,a.die,a.bonus,a.passed,a.note FROM community_event_actions a JOIN community_event_players p ON p.event_key=a.event_key AND p.user_id=a.user_id WHERE a.event_key=? AND a.chapter_no=? AND a.user_id=?',[key,day,u.id]);
   const map=(r:any):EventAction=>({name:r.name,role:r.role,choice:Number(r.choice),die:Number(r.die),bonus:Number(r.bonus),passed:!!r.passed,note:r.note});
   const [legacy]=await pool.query("SELECT ch.id,ch.name,c.name AS campaignName,l.relationship FROM community_event_legacy l JOIN characters ch ON ch.id=l.character_id JOIN campaigns c ON c.id=ch.campaign_id JOIN campaign_members m ON m.campaign_id=c.id AND m.user_id=l.user_id WHERE l.event_key=? AND l.user_id=? AND ch.owner_id=l.user_id AND m.role<>'spectator'",[key,u.id]);
   result.event={...window,state,legacy:legacy??null,registrationOpen:!row.finished&&registrationOpen(window,now),open:!row.finished&&canAct(window,state.chapter,day,now),participants:Number(participants.n),avatar:p??null,myAction:mine?map(mine):null,counts:(await counts(pool,key,day)).votes,actions:rows.map(map)};
  }
  res.json(result);
 }));
 app.post(path+'/join',route(async(req,res)=>{
  const u=await ctx.requireUser(req),b=z.object({key:keySchema,name:z.string().trim().min(2).max(80),role:z.enum(eventRoles)}).strict().parse(req.body);
  await eventTransaction(b.key,async(db,row)=>{
   const window=windowOf(row),state=parse<EventState>(row.payload),now=Date.now();
   need(!row.finished&&registrationOpen(window,now),'Registration is closed');
   const [existing]=await db.query('SELECT user_id FROM community_event_players WHERE event_key=? AND user_id=?',[b.key,u.id]);need(!existing,'You already joined this event');
   await db.query('INSERT INTO community_event_players(event_key,user_id,avatar_name,avatar_role,joined_ms) VALUES(?,?,?,?,?)',[b.key,u.id,b.name,b.role,now]);
  });res.status(201).json({ok:true});
 }));
 app.get(path+'/legacy-options',route(async(req,res)=>{
  const u=await ctx.requireUser(req);
  res.json(await pool.query("SELECT ch.id,ch.name,c.name AS campaignName FROM characters ch JOIN campaigns c ON c.id=ch.campaign_id JOIN campaign_members m ON m.campaign_id=c.id AND m.user_id=? WHERE ch.owner_id=? AND m.role<>'spectator' ORDER BY c.name,ch.name",[u.id,u.id]));
 }));
 app.post(path+'/cancel-registration',route(async(req,res)=>{
  const u=await ctx.requireUser(req),b=z.object({key:keySchema}).strict().parse(req.body);
  await eventTransaction(b.key,async(db,row)=>{
   need(!row.finished&&registrationOpen(windowOf(row),Date.now()),'Registration is closed');
   await db.query('DELETE FROM community_event_players WHERE event_key=? AND user_id=?',[b.key,u.id]);
  });res.json({ok:true});
 }));
 app.put(path+'/legacy',route(async(req,res)=>{
  const u=await ctx.requireUser(req),b=z.object({key:keySchema,characterId:z.string().uuid().nullable(),relationship:z.enum(legacyRelationships)}).strict().parse(req.body);
  await eventTransaction(b.key,async(db,row)=>{
   const [p]=await db.query('SELECT user_id FROM community_event_players WHERE event_key=? AND user_id=?',[b.key,u.id]);need(p,'Register for the event first',403);
   if(!b.characterId){await db.query('DELETE FROM community_event_legacy WHERE event_key=? AND user_id=?',[b.key,u.id]);return;}
   const [ch]=await db.query("SELECT ch.id FROM characters ch JOIN campaign_members m ON m.campaign_id=ch.campaign_id AND m.user_id=? WHERE ch.id=? AND ch.owner_id=? AND m.role<>'spectator' FOR UPDATE",[u.id,b.characterId,u.id]);need(ch,'Character not available',403);
   await db.query('INSERT INTO community_event_legacy(event_key,user_id,character_id,relationship) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE character_id=VALUES(character_id),relationship=VALUES(relationship)',[b.key,u.id,b.characterId,b.relationship]);
  });res.json({ok:true});
 }));
 app.post(path+'/action',route(async(req,res)=>{
  const u=await ctx.requireUser(req),b=z.object({key:keySchema,day:z.number().int().min(1).max(7),choice:z.number().int().min(0).max(2),note:z.string().trim().max(300).default('')}).strict().parse(req.body);
  await eventTransaction(b.key,async(db,row)=>{
   const state=parse<EventState>(row.payload),window=windowOf(row),now=Date.now();need(!row.finished&&canAct(window,state.chapter,b.day,now),'This chapter is closed or changed');
   const [p]=await db.query('SELECT avatar_role FROM community_event_players WHERE event_key=? AND user_id=?',[b.key,u.id]);need(p,'Join the event first',403);
   const [prior]=await db.query('SELECT user_id FROM community_event_actions WHERE event_key=? AND chapter_no=? AND user_id=?',[b.key,b.day,u.id]);need(!prior,'You already acted in this chapter');
   const roll=rollEvent(p.avatar_role,state.chapter!.choices[b.choice]);
   await db.query('INSERT INTO community_event_actions(event_key,chapter_no,user_id,choice_no,die,bonus,passed,note,created_ms) VALUES(?,?,?,?,?,?,?,?,?)',[b.key,b.day,u.id,b.choice,roll.die,roll.bonus,roll.passed,b.note,now]);
  });res.status(201).json({ok:true});
 }));
}
