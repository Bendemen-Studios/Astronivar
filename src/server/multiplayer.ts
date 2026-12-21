import {check,expeditionAvailable,contributeExpedition,DAY} from './ship-operations-rules.js';
import type {Expedition,ExpeditionView} from '../shared/ship-operations.js';
import type {Sheet} from '../shared/model.js';
import {sharedPositionAllowed} from './world-rules.js';
import {randomUUID,randomInt} from 'node:crypto';
import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {z} from 'zod';
import {pool} from './db.js';
import {transaction} from './asset-routes.js';
import {AssetError} from './asset-rules.js';
import {canPlay,canManage,type Campaign,type User} from '../shared/model.js';
import type {GlobalMission,Profile,Timeline,MultiplayerLink,Ranking} from '../shared/multiplayer.js';
import {missionWeek,generateMission,normalize,sameContinuity,timelineMatch,locationMatch,meetingPlayable,meetingSuggestion,missionPoints,ranked} from './multiplayer-rules.js';
import {planState} from './plan-db.js';
import {TIERS} from '../shared/plans.js';
type DB=PoolConnection|typeof pool;
type Ctx={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string)=>Promise<void>};
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
const uuid=z.string().uuid(),text=(length:number)=>z.string().trim().min(1).max(length);
const need=(ok:unknown,message='Insufficient permissions',status=403)=>{if(!ok)throw new AssetError(status,message);};
const query=(sql:string,args:unknown[]=[])=>pool.query(sql,args);
const asTimeline=(r:any):Timeline=>({continuity:r.continuity,era:r.era,date:r.galaxy_date,location:r.location});
const publicProfile=(r:any):Profile=>({enabled:!!r?.enabled,alias:r?.alias||'',continuity:r?.continuity||''});
async function profile(db:DB,id:string){const [r]=await db.query('SELECT c.id,c.name,c.created_by,c.era,c.galaxy_date,c.location,p.enabled,p.alias,p.continuity FROM campaigns c LEFT JOIN multiplayer_profiles p ON p.campaign_id=c.id WHERE c.id=?',[id]);return r;}
async function member(db:DB,id:string,u:User){const [m]=await db.query('SELECT role FROM campaign_members WHERE campaign_id=? AND user_id=?',[id,u.id]);need(m,'Campaign membership required');return m;}
async function activeSeat(db:DB,id:string,u:User,manage=false){
 const m=await member(db,id,u),p=await profile(db,id),plan=await planState(db,id);
 const gms=plan.members.filter(r=>['gm','assistant_gm'].includes(r.role)).sort((a,b)=>a.user_id===p.created_by?-1:b.user_id===p.created_by?1:a.user_id.localeCompare(b.user_id));
 const players=plan.members.filter(r=>r.role==='player'||r.player_mode).sort((a,b)=>a.user_id.localeCompare(b.user_id));
 const actual=plan.members.find(r=>r.user_id===u.id);
 const gm=gms[0]?.user_id===u.id&&['gm','assistant_gm'].includes(m.role);
 if(manage)need(gm&&(!actual?.player_mode||u.id===p.created_by),'Campaign organizer required');
 else need((gm&&!actual?.player_mode)||(players.slice(0,TIERS[plan.tier].players).some(r=>r.user_id===u.id)&&!(plan.mode==='manual'&&plan.gms===0)),'Active player or GM required');
}
async function organizer(db:DB,id:string,u:User,_c:Campaign){await activeSeat(db,id,u,true);}
async function ownCharacter(db:DB,cid:string,u:User,id:string){
 const [r]=await db.query("SELECT name FROM characters WHERE id=? AND campaign_id=? AND owner_id=? AND status='active'",[id,cid,u.id]);need(r,'Choose your own active character');return r.name as string;
}
const rowMission=(r:any):GlobalMission=>({key:r.week_key,startsAt:Number(r.starts_ms),endsAt:Number(r.ends_ms),title:r.title,narrative:r.narrative,objectives:typeof r.objectives==='string'?JSON.parse(r.objectives):r.objectives});
export async function currentGlobalMission(now=Date.now()):Promise<GlobalMission>{
 const week=missionWeek(now),m=generateMission(week);
 await query('INSERT IGNORE INTO global_missions(week_key,starts_ms,ends_ms,title,narrative,objectives) VALUES(?,?,?,?,?,?)',[m.key,m.startsAt,m.endsAt,m.title,m.narrative,JSON.stringify(m.objectives)]);
 const [r]=await query('SELECT * FROM global_missions WHERE week_key=?',[week.key]);return rowMission(r);
}
export function startGlobalMissions(){
 let last='';
 const tick=async()=>{try{const key=missionWeek().key;if(key===last)return;await currentGlobalMission();last=key;}catch(e){console.error('Global mission scheduler failed',e);}};
 void tick();setInterval(()=>void tick(),15000).unref();
}
async function leaderboard(cid:string,week:string|null):Promise<Ranking[]>{
 const rows=await query(`SELECT x.campaign_id,p.alias,SUM(x.n) AS objectives,SUM(x.n=3) AS completed
 FROM (SELECT campaign_id,week_key,COUNT(*) AS n FROM global_completions ${week?'WHERE week_key=?':''} GROUP BY campaign_id,week_key) x
 JOIN multiplayer_profiles p ON p.campaign_id=x.campaign_id AND p.enabled=TRUE GROUP BY x.campaign_id,p.alias`,week?[week]:[]);
 return ranked<Omit<Ranking,'rank'>>(rows.map((r:any)=>({alias:r.alias,points:missionPoints(Number(r.objectives),Number(r.completed)),objectives:Number(r.objectives),completed:Number(r.completed),mine:r.campaign_id===cid}))).slice(0,100);
}
async function pair<T>(a:string,b:string,work:(db:PoolConnection)=>Promise<T>){
 need(a!==b,'Choose another campaign',400);
 const db=await pool.getConnection();try{await db.beginTransaction();for(const id of [a,b].sort()){const [r]=await db.query('SELECT id FROM campaigns WHERE id=? FOR UPDATE',[id]);need(r,'Campaign unavailable',404);}
 const value=await work(db);await db.commit();return value;
 }catch(e){await db.rollback();throw e;}finally{db.release();}
}
function otherId(r:any,cid:string){return r.campaign_a===cid?r.campaign_b:r.campaign_a;}
async function linkById(db:DB,id:string,cid:string){const [r]=await db.query('SELECT * FROM multiplayer_links WHERE id=? AND (campaign_a=? OR campaign_b=?)',[id,cid,cid]);need(r,'Multiplayer link not found',404);return r;}
function playable(r:any,a:any,b:any,now=Date.now()){
 return r.kind==='meeting'&&r.status==='accepted'&&a?.enabled&&b?.enabled&&meetingPlayable(asTimeline(a),asTimeline(b),asTimeline(r))&&(!r.scheduled_ms||now>=Number(r.scheduled_ms));
}
export function registerMultiplayer(app:Express,ctx:Ctx){
 const base='/api/campaigns/:id/multiplayer',guard=async(req:Request)=>{const u=await ctx.requireUser(req);const c=await ctx.campaign(u,uuid.parse(req.params.id));await member(pool,c.id,u);return {u,c};};
 app.get(base+'/global',route(async(req,res)=>{
  const {u,c}=await guard(req),m=await currentGlobalMission(),p=await profile(pool,c.id),plan=await planState(pool,c.id);
  const completed=await query('SELECT objective_no FROM global_completions WHERE campaign_id=? AND week_key=? ORDER BY objective_no',[c.id,m.key]);
  const actions=await query('SELECT objective_no,character_name,action_text,created_ms,user_id FROM global_actions WHERE campaign_id=? AND week_key=? ORDER BY created_ms DESC',[c.id,m.key]);
  const leaders=await leaderboard(c.id,m.key),allTime=await leaderboard(c.id,null);
  res.json({mission:m,enabled:!!p.enabled,automatic:plan.automatic,completed:completed.map((r:any)=>Number(r.objective_no)),actions:actions.map((r:any)=>({objective:Number(r.objective_no),characterName:r.character_name,action:r.action_text,at:Number(r.created_ms),mine:r.user_id===u.id})),leaders,allTime});
 }));
 app.post(base+'/global/action',route(async(req,res)=>{
  const {u,c}=await guard(req),b=z.object({week:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),objective:z.number().int().min(0).max(2),characterId:uuid,action:text(1000)}).strict().parse(req.body);
  need(canPlay(c.role));const m=await currentGlobalMission();need(m.key===b.week,'The weekly mission has changed',409);
  await transaction(c.id,async db=>{
   const p=await profile(db,c.id);need(p.enabled,'Enable multiplayer first');
   await activeSeat(db,c.id,u);need(Date.now()<m.endsAt,'The mission has ended',409);
   const name=await ownCharacter(db,c.id,u,b.characterId);
   const [done]=await db.query('SELECT objective_no FROM global_completions WHERE campaign_id=? AND week_key=? AND objective_no=?',[c.id,m.key,b.objective]);need(!done,'Objective already completed',409);
   const [old]=await db.query('SELECT user_id FROM global_actions WHERE campaign_id=? AND week_key=? AND objective_no=? AND user_id=?',[c.id,m.key,b.objective,u.id]);need(!old,'You already contributed to this objective',409);
   await db.query('INSERT INTO global_actions(week_key,campaign_id,objective_no,user_id,character_name,action_text,created_ms) VALUES(?,?,?,?,?,?,?)',[m.key,c.id,b.objective,u.id,name,b.action,Date.now()]);
   const plan=await planState(db,c.id);
   if(plan.automatic){
    const reports=await db.query('SELECT user_id FROM global_actions WHERE campaign_id=? AND week_key=? AND objective_no=?',[c.id,m.key,b.objective]);
    const valid=new Set(plan.members.filter(r=>r.role==='player'||r.player_mode).map(r=>r.user_id));
    const total=reports.filter((r:any)=>valid.has(r.user_id)).length;
    if(total>=Math.max(1,Math.min(2,valid.size)))await db.query('INSERT IGNORE INTO global_completions(week_key,campaign_id,objective_no,approved_ms,approved_by) VALUES(?,?,?,?,NULL)',[m.key,c.id,b.objective,Date.now()]);
   }
  });await ctx.notify(c.id);res.json({ok:true});
 }));
 app.post(base+'/global/approve',route(async(req,res)=>{
  const {u,c}=await guard(req),b=z.object({week:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),objective:z.number().int().min(0).max(2)}).strict().parse(req.body);
  need(canManage(c.role));const m=await currentGlobalMission();need(m.key===b.week,'The weekly mission has changed',409);
  await transaction(c.id,async db=>{
   const p=await profile(db,c.id),plan=await planState(db,c.id);need(p.enabled,'Enable multiplayer first');need(!plan.automatic,'Automatic campaigns complete objectives through player contributions');
   await activeSeat(db,c.id,u,true);need(Date.now()<m.endsAt,'The mission has ended',409);
   const [action]=await db.query('SELECT user_id FROM global_actions WHERE campaign_id=? AND week_key=? AND objective_no=? LIMIT 1',[c.id,m.key,b.objective]);need(action,'A player contribution is required',409);
   await db.query('INSERT IGNORE INTO global_completions(week_key,campaign_id,objective_no,approved_ms,approved_by) VALUES(?,?,?,?,?)',[m.key,c.id,b.objective,Date.now(),u.id]);
  });await ctx.notify(c.id);res.json({ok:true});
 }));
 app.get(base+'/directory',route(async(req,res)=>{
  const {u,c}=await guard(req),p=await profile(pool,c.id),m=await member(pool,c.id,u),manage=(p.created_by===u.id&&['gm','assistant_gm'].includes(m.role))||canManage(c.role);
  const list=p.enabled?await query('SELECT c.id,c.era,c.galaxy_date,c.location,p.alias,p.continuity FROM campaigns c JOIN multiplayer_profiles p ON p.campaign_id=c.id AND p.enabled=TRUE WHERE c.id<>? ORDER BY p.alias LIMIT 250',[c.id]):[];
  const own=asTimeline(p),directory=list.map((r:any)=>({id:r.id,alias:r.alias,continuity:r.continuity,era:r.era,date:r.galaxy_date,location:r.location,timelineMatch:timelineMatch(own,asTimeline(r)),locationMatch:locationMatch(own,asTimeline(r)),suggestion:meetingSuggestion(own,asTimeline(r))})).sort((a:any,b:any)=>Number(b.timelineMatch)-Number(a.timelineMatch)||Number(b.locationMatch)-Number(a.locationMatch)||a.alias.localeCompare(b.alias));
  const links=await query('SELECT * FROM multiplayer_links WHERE campaign_a=? OR campaign_b=? ORDER BY created_ms DESC LIMIT 100',[c.id,c.id]);
  const profiles=new Map<string,any>([[c.id,p]]);
  for(const id of new Set<string>(links.map((r:any)=>otherId(r,c.id))))profiles.set(id,await profile(pool,id));
  const records:MultiplayerLink[]=links.map((r:any)=>{const other=profiles.get(otherId(r,c.id));return {id:r.id,kind:r.kind,status:r.status,incoming:r.proposed_by!==c.id,otherAlias:other?.enabled?other.alias:'Unavailable campaign',title:r.title,premise:r.premise,continuity:r.continuity,era:r.era,date:r.galaxy_date,location:r.location,scheduledAt:r.scheduled_ms===null?null:Number(r.scheduled_ms),canPlay:!!playable(r,p,other)};});
  res.json({profile:publicProfile(p),manage,ownTimeline:{continuity:p.continuity||'',era:p.era,date:p.galaxy_date,location:p.location},directory,links:records});
 }));
 app.put(base+'/profile',route(async(req,res)=>{
  const {u,c}=await guard(req),b=z.object({enabled:z.boolean(),alias:text(100),continuity:text(100)}).strict().parse(req.body);
  await transaction(c.id,async db=>{
   await organizer(db,c.id,u,c);
   await db.query('INSERT INTO multiplayer_profiles(campaign_id,enabled,alias,continuity) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled),alias=VALUES(alias),continuity=VALUES(continuity)',[c.id,b.enabled,b.alias,b.continuity]);
  });await ctx.notify(c.id);res.json({ok:true});
 }));
 app.post(base+'/links',route(async(req,res)=>{
  const {u,c}=await guard(req),b=z.object({target:uuid,kind:z.enum(['alliance','meeting']),scheduledAt:z.number().int().positive().nullable()}).strict().parse(req.body);
  if(b.scheduledAt!==null)need(b.scheduledAt>=Date.now()-60000&&b.scheduledAt<=Date.now()+90*86400000,'Choose a time within the next 90 days',400);
  const id=randomUUID();
  await pair(c.id,b.target,async db=>{
   await organizer(db,c.id,u,c);const a=await profile(db,c.id),other=await profile(db,b.target);need(a.enabled&&other?.enabled,'Both campaigns must enable multiplayer');
   const ta=asTimeline(a),tb=asTimeline(other);
   need(sameContinuity(ta,tb),'The campaigns belong to different continuities',409);
   if(b.kind==='meeting')need(timelineMatch(ta,tb),'Campaign era and galactic date must match',409);
   const [aId,bId]=[c.id,b.target].sort();
   const [old]=await db.query("SELECT id FROM multiplayer_links WHERE campaign_a=? AND campaign_b=? AND kind=? AND status IN ('pending','accepted')",[aId,bId,b.kind]);need(!old,'A proposal or active link already exists',409);
   const location=b.kind==='meeting'?tb.location:'';
   const title=b.kind==='alliance'?'Alliance charter':'Rendezvous at '+location;
   const premise=b.kind==='alliance'?'Establish a cooperative relationship between the campaigns. Coordinate shared quests and future encounters without merging private campaign data.':meetingSuggestion(ta,tb);
   await db.query('INSERT INTO multiplayer_links(id,campaign_a,campaign_b,proposed_by,kind,title,premise,continuity,era,galaxy_date,location,scheduled_ms,created_ms) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',[id,aId,bId,c.id,b.kind,title.slice(0,120),premise.slice(0,1000),ta.continuity,ta.era,ta.date,location,b.kind==='meeting'?b.scheduledAt:null,Date.now()]);
  });await Promise.all([ctx.notify(c.id),ctx.notify(b.target)]);res.status(201).json({id});
 }));
 app.post(base+'/links/:linkId/respond',route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.linkId),b=z.object({action:z.enum(['accept','decline','close'])}).strict().parse(req.body);
  const initial=await linkById(pool,id,c.id),other=otherId(initial,c.id);
  await pair(c.id,other,async db=>{
   await organizer(db,c.id,u,c);const r=await linkById(db,id,c.id);
   if(b.action==='close'){need(['pending','accepted'].includes(r.status),'Link is already closed',409);await db.query("UPDATE multiplayer_links SET status='closed' WHERE id=?",[id]);return;}
   need(r.status==='pending'&&r.proposed_by!==c.id,'Only the receiving organizer may respond',409);
   if(b.action==='accept'){const a=await profile(db,c.id),p=await profile(db,other);need(a.enabled&&p.enabled,'Both campaigns must enable multiplayer');need(sameContinuity(asTimeline(a),asTimeline(p))&&sameContinuity(asTimeline(a),asTimeline(r)),'Continuity changed',409);
    if(r.kind==='meeting')need(timelineMatch(asTimeline(a),asTimeline(p))&&timelineMatch(asTimeline(a),asTimeline(r)),'Timeline changed before acceptance',409);}
   await db.query('UPDATE multiplayer_links SET status=? WHERE id=?',[b.action==='accept'?'accepted':'declined',id]);
  });await Promise.all([ctx.notify(c.id),ctx.notify(other)]);res.json({ok:true});
 }));
 // Shared expeditions use the same two-campaign transaction and consent as Meet & Play.
 type ExpeditionState={active:Expedition|null;history:Expedition[]};
 const expeditionPath=base+'/links/:linkId/expedition';
 async function readExpedition(db:DB,id:string):Promise<ExpeditionState>{
  const [r]=await db.query('SELECT payload FROM shared_expeditions WHERE link_id=?',[id]);
  return r?(typeof r.payload==='string'?JSON.parse(r.payload):r.payload):{active:null,history:[]};
 }
 const expeditionReady=(r:any,a:any,b:any,now=Date.now())=>r.status==='accepted'&&a?.enabled&&b?.enabled&&sameContinuity(asTimeline(a),asTimeline(r))&&expeditionAvailable(asTimeline(a),asTimeline(b),r.kind==='meeting'?asTimeline(r):null,r.scheduled_ms?Number(r.scheduled_ms):null,now);
 app.get(expeditionPath,route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.linkId),r=await linkById(pool,id,c.id),a=await profile(pool,c.id),b=await profile(pool,otherId(r,c.id));
  need(r.status==='accepted'&&a.enabled&&b?.enabled,'Expedition unavailable',409);
  const s=await readExpedition(pool,id),p=await planState(pool,c.id),mine=r.campaign_a===c.id?'a':'b';
  const current=s.active&&s.active.finished===null?s.active:null;
  const available=!!expeditionReady(r,a,b)&&(!current||expeditionAvailable(asTimeline(a),asTimeline(b),{continuity:current.continuity,era:current.era,date:current.date,location:current.location},null,Date.now()));
  const view:ExpeditionView={...s,available,mine,canPlay:canPlay(c.role)&&(p.mode==='manual'||p.automatic),canStart:p.mode==='manual'?canManage(c.role):p.automatic&&canPlay(c.role)};res.json(view);
 }));
 app.post(expeditionPath,route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.linkId),body=z.discriminatedUnion('action',[
   z.object({action:z.literal('start')}).strict(),
   z.object({action:z.literal('cancel'),id:uuid}).strict(),
   z.object({action:z.literal('contribute'),id:uuid,shipId:uuid,characterId:uuid,task:z.enum(['survey','navigation','engineering'])}).strict()
  ]).parse(req.body);
  need(canPlay(c.role));const initial=await linkById(pool,id,c.id),other=otherId(initial,c.id);
  await pair(c.id,other,async db=>{
   const r=await linkById(db,id,c.id),a=await profile(db,c.id),b=await profile(db,other),p=await planState(db,c.id);
   await activeSeat(db,c.id,u);
   const s=await readExpedition(db,id),now=Date.now();
   if(body.action==='cancel'){
    await organizer(db,c.id,u,c);need(s.active&&s.active.id===body.id&&s.active.finished===null,'Expedition changed',409);
    s.active!.finished=now;s.active!.outcome='Expedition cancelled by a campaign organizer.';
   }else{
    need(expeditionReady(r,a,b,now),'Expedition requires matching timeline, location and accepted multiplayer link',409);
    need(p.mode==='manual'||p.automatic,'Automatic mode requires an active AI-enabled plan');
    const partnerPlan=await planState(db,other);need(partnerPlan.mode==='manual'||partnerPlan.automatic,'Partner campaign is unavailable',409);
    if(body.action==='start'){
     if(p.mode==='manual')await organizer(db,c.id,u,c);
     need(!s.active||(s.active.finished!==null&&now-s.active.started>=DAY),'An active expedition or cooldown exists',409);
     if(s.active)s.history=[...s.history,s.active].slice(-10);
     s.active={id:randomUUID(),title:'Frontier signal expedition',location:a.location,date:a.galaxy_date,era:a.era,continuity:a.continuity,started:now,finished:null,contributions:{},outcome:null};
    }else{
     const e=s.active;need(e&&e.id===body.id&&e.finished===null,'Expedition changed',409);
     need(expeditionAvailable(asTimeline(a),asTimeline(b),{continuity:e!.continuity,era:e!.era,date:e!.date,location:e!.location},null,now),'Expedition timeline changed',409);
     const [ch]=await db.query("SELECT ch.sheet FROM characters ch JOIN ships sh ON sh.campaign_id=ch.campaign_id JOIN galaxy_locations l ON l.id=sh.location_id AND l.campaign_id=sh.campaign_id WHERE ch.id=? AND ch.owner_id=? AND ch.status='active' AND ch.campaign_id=? AND sh.id=? AND sh.status IN ('active','docked') AND NOT l.hidden AND NOT l.archived AND (sh.owner_character_id=ch.id OR EXISTS(SELECT 1 FROM ship_crew sc WHERE sc.ship_id=sh.id AND sc.character_id=ch.id)) AND l.name IS NOT NULL",[body.characterId,u.id,c.id,body.shipId]);
     need(ch,'Choose your own active crew member aboard an operational public ship');
     const [loc]=await db.query('SELECT l.name,sh.stats FROM ships sh JOIN galaxy_locations l ON l.id=sh.location_id WHERE sh.id=? AND sh.campaign_id=?',[body.shipId,c.id]);
     const [ops]=await db.query('SELECT payload FROM ship_operations WHERE ship_id=? AND campaign_id=?',[body.shipId,c.id]);
     const stats=typeof loc.stats==='string'?JSON.parse(loc.stats):loc.stats,operation=ops?(typeof ops.payload==='string'?JSON.parse(ops.payload):ops.payload):null;
     const sheet:Sheet=typeof ch.sheet==='string'?JSON.parse(ch.sheet):ch.sheet;
     need(normalize(loc.name)===normalize(a.location)&&stats.hull>0&&sheet.health>0&&operation?.battle?.status!=='active','Crew and operational ship must be at the expedition location',409);
     const slot=r.campaign_a===c.id?'a':'b';
     need(!e!.contributions[slot],'Your campaign already contributed',409);
     const task=body.task,skill=task==='survey'?'Perception':task==='navigation'?'Piloting':'Engineering';
     contributeExpedition(e!,slot,{alias:a.alias,task,check:check(sheet,skill,12)},now);
    }
   }
   await db.query('INSERT INTO shared_expeditions(link_id,payload) VALUES(?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)',[id,JSON.stringify(s)]);
  });await Promise.all([ctx.notify(c.id),ctx.notify(other)]);res.json({ok:true});
 }));
 app.get(base+'/links/:linkId/turns',route(async(req,res)=>{
  const {c,u}=await guard(req),id=uuid.parse(req.params.linkId),r=await linkById(pool,id,c.id),p=await profile(pool,c.id),other=await profile(pool,otherId(r,c.id));
  need(r.kind==='meeting'&&r.status==='accepted'&&p.enabled&&other?.enabled,'Meeting unavailable');
  const turns=await query('SELECT id,campaign_alias AS alias,character_name AS characterName,action_text AS action,dice_value AS dice,created_ms AS at FROM multiplayer_turns WHERE link_id=? ORDER BY created_ms DESC,id DESC LIMIT 100',[id]);
  const positions=await query("SELECT ch.id AS characterId,ch.name AS characterName,p.alias,mp.x,mp.y,ch.owner_id=? AND mp.campaign_id=? AS mine FROM multiplayer_positions mp JOIN characters ch ON ch.id=mp.character_id AND ch.campaign_id=mp.campaign_id JOIN multiplayer_profiles p ON p.campaign_id=mp.campaign_id WHERE mp.link_id=? AND ch.status='active'",[u.id,c.id,id]);
  res.json({positions:positions.map((x:any)=>({...x,x:Number(x.x),y:Number(x.y),mine:!!x.mine})),canPlay:!!playable(r,p,other),turns:turns.reverse().map((t:any)=>({...t,at:Number(t.at),dice:t.dice===null?null:Number(t.dice)}))});
 }));
 app.post(base+'/links/:linkId/position',route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.linkId),b=z.object({characterId:uuid,x:z.number().int().min(0).max(7),y:z.number().int().min(0).max(5)}).strict().parse(req.body);
  need(canPlay(c.role));const initial=await linkById(pool,id,c.id),other=otherId(initial,c.id);
  await pair(c.id,other,async db=>{
   await activeSeat(db,c.id,u);const r=await linkById(db,id,c.id),p=await profile(db,c.id),q=await profile(db,other);need(playable(r,p,q),'Meetup requires matching timeline and location',409);
   await ownCharacter(db,c.id,u,b.characterId);
   const [old]=await db.query('SELECT x,y FROM multiplayer_positions WHERE link_id=? AND character_id=?',[id,b.characterId]);
   need(sharedPositionAllowed(old?{x:Number(old.x),y:Number(old.y)}:undefined,b),'Move one adjacent tile or enter at 1,1',400);
   await db.query('INSERT INTO multiplayer_positions(link_id,character_id,campaign_id,x,y) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE x=VALUES(x),y=VALUES(y)',[id,b.characterId,c.id,b.x,b.y]);
  });await Promise.all([ctx.notify(c.id),ctx.notify(other)]);res.json({ok:true});
 }));
 app.post(base+'/links/:linkId/turns',route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.linkId),b=z.object({characterId:uuid,action:text(1000),roll:z.boolean()}).strict().parse(req.body);
  need(canPlay(c.role));const initial=await linkById(pool,id,c.id),otherIdValue=otherId(initial,c.id);
  await pair(c.id,otherIdValue,async db=>{
   await activeSeat(db,c.id,u);const r=await linkById(db,id,c.id),p=await profile(db,c.id),other=await profile(db,otherIdValue);need(playable(r,p,other),'Meetup requires accepted proposal, matching timeline, location and scheduled time',409);
   const name=await ownCharacter(db,c.id,u,b.characterId);
   const [recent]=await db.query('SELECT created_ms FROM multiplayer_turns WHERE link_id=? AND user_id=? ORDER BY created_ms DESC LIMIT 1',[id,u.id]);need(!recent||Date.now()-Number(recent.created_ms)>=2000,'Please wait before posting again',429);
   await db.query('INSERT INTO multiplayer_turns(id,link_id,campaign_id,user_id,character_name,campaign_alias,action_text,dice_value,created_ms) VALUES(?,?,?,?,?,?,?,?,?)',[randomUUID(),id,c.id,u.id,name,p.alias,b.action,b.roll?randomInt(1,21):null,Date.now()]);
  });await Promise.all([ctx.notify(c.id),ctx.notify(otherIdValue)]);res.json({ok:true});
 }));
}
