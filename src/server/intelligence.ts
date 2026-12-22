import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {z} from 'zod';
import {pool} from './db.js';
import {transaction} from './asset-routes.js';
import {AssetError} from './asset-rules.js';
import {planState} from './plan-db.js';
import {canManage,canPlay,type Campaign,type User} from '../shared/model.js';
import type {Intelligence,IntelligenceView} from '../shared/intelligence.js';
import {addMemory,createEvent,newIntelligence,settleEvent,tally,publicNpc,DAY} from './intelligence-rules.js';
type DB=PoolConnection|typeof pool;
type Ctx={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string)=>Promise<void>};
const parse=(v:any)=>typeof v==='string'?JSON.parse(v):v;
export async function readIntelligence(db:DB,id:string):Promise<Intelligence>{
 const rows=await db.query('SELECT payload FROM campaign_intelligence WHERE campaign_id=?',[id]);return rows.length?parse(rows[0].payload):newIntelligence();
}
async function save(db:DB,id:string,s:Intelligence,due:number|null){
 await db.query('INSERT INTO campaign_intelligence(campaign_id,payload,due_ms) VALUES(?,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload),due_ms=VALUES(due_ms)',[id,JSON.stringify(s),due]);
}
export async function visibleNpcs(db:DB,id:string):Promise<({id:string}&ReturnType<typeof publicNpc>)[]>{
 const rows=await db.query("SELECT id,data FROM story_entries WHERE campaign_id=? AND kind='npcs' AND visible ORDER BY updated_at DESC LIMIT 100",[id]);
 return rows.map((r:any)=>({id:r.id,...publicNpc(parse(r.data))}));
}
export async function intelligenceContext(db:DB,id:string){
 const s=await readIntelligence(db,id);
 return {arcChapter:s.chapter,memory:s.memory.slice(-15).map(m=>m.text),recentOutcomes:s.history.slice(-5),currentEvent:s.event?{title:s.event.title,description:s.event.description}:null};
}
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('memory'),text:z.string().trim().min(1).max(500)}).strict(),
 z.object({action:z.literal('removeMemory'),id:z.string().uuid()}).strict(),
 z.object({action:z.literal('settings'),enabled:z.boolean()}).strict(),
 z.object({action:z.literal('generate')}).strict(),
 z.object({action:z.literal('vote'),id:z.string().uuid(),choice:z.number().int().min(0).max(2)}).strict(),
 z.object({action:z.literal('resolve'),id:z.string().uuid(),choice:z.number().int().min(0).max(2)}).strict()
]);
const eligibleUsers=(p:Awaited<ReturnType<typeof planState>>)=>new Set(p.members.filter(m=>['gm','assistant_gm','player'].includes(m.role)).map(m=>m.user_id));
export function registerIntelligence(app:Express,ctx:Ctx){
 const path='/api/campaigns/:id/intelligence',wrap=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req);return {u,c:await ctx.campaign(u,req.params.id)};};
 app.get(path,wrap(async(req,res)=>{
  const {u,c}=await guard(req),p=await planState(pool,c.id),s=await readIntelligence(pool,c.id);
  const event=s.event?((({votes,...e})=>({...e,myVote:votes[u.id]??null,counts:tally(s.event!,eligibleUsers(p))}))(s.event)):null;
  const result:IntelligenceView={...s,event,eligible:p.automatic,mode:p.mode,npcs:(await visibleNpcs(pool,c.id)).map(({id,name})=>({id,name}))};res.json(result);
 }));
 app.post(path,wrap(async(req,res)=>{
  const {u,c}=await guard(req),b=schema.parse(req.body);
  if(b.action==='vote'?!canPlay(c.role):!canManage(c.role))throw new AssetError(403,'Insufficient permissions');
  await transaction(c.id,async db=>{
   const p=await planState(db,c.id),s=await readIntelligence(db,c.id),now=Date.now(),eligible=eligibleUsers(p);
   // Recheck membership and role while holding the campaign lock.
   const member=p.members.find(m=>m.user_id===u.id);
   if(!u.isAdmin&&(!member||(b.action==='vote'?!eligible.has(u.id):!canManage(member.role as Campaign['role'])||member.player_mode)))throw new AssetError(403,'Insufficient permissions');
   if(b.action==='memory')addMemory(s,b.text,now);
   else if(b.action==='removeMemory')s.memory=s.memory.filter(m=>m.id!==b.id||m.source!=='gm');
   else if(b.action==='settings'){
    if(b.enabled&&!p.automatic)throw new AssetError(403,'Automatic mode requires an active AI-enabled plan');
    if(b.enabled&&!s.automatic&&s.event)s.event.deadline=now+DAY;
    s.automatic=b.enabled;
   }else if(b.action==='generate'){
    if(p.mode!=='manual'&&(!p.automatic||!s.automatic))throw new AssetError(403,'Enable automatic story events first');
    if(s.event||s.nextAt>now)throw new AssetError(409,'A story event is active or cooling down');
    s.event=createEvent(c.id,s.chapter,now,s.history.at(-1)?.effect,c.universeKind==='custom');
   }else{
    if(!s.event||s.event.id!==b.id)throw new AssetError(409,'Story event changed');
    if(b.action==='vote'){
     if(p.mode!=='manual'&&!p.automatic)throw new AssetError(403,'Automatic mode requires an active AI-enabled plan');
     if(p.mode==='automatic'&&(!eligible.has(u.id)||!s.automatic||s.event.deadline<=now))throw new AssetError(409,'Voting is unavailable or closed');
     if(p.mode==='manual'&&!eligible.has(u.id))throw new AssetError(403,'Campaign membership required');
     s.event.votes[u.id]=b.choice;
    }else{
     if(p.mode!=='manual')throw new AssetError(403,'Automatic events resolve through group voting');
     settleEvent(s,eligible,now,b.choice);
    }
   }
   await save(db,c.id,s,s.automatic?(s.event?.deadline??s.nextAt):null);
  });
  await ctx.notify(c.id);res.json({ok:true});
 }));
 let running=false;
 async function tick(){
  if(running)return;running=true;
  try{
   const rows=await pool.query('SELECT campaign_id FROM campaign_intelligence WHERE due_ms<=? ORDER BY due_ms LIMIT 50',[Date.now()]);
   for(const row of rows){const id=row.campaign_id;try{
    const changed=await transaction(id,async db=>{
     const p=await planState(db,id),s=await readIntelligence(db,id),now=Date.now();
     if(!s.automatic)return false;
     if(!p.automatic){await save(db,id,s,now+3600000);return false;}
     if(s.event&&s.event.deadline<=now)settleEvent(s,eligibleUsers(p),now);
     else if(!s.event&&s.nextAt<=now){const [row]=await db.query('SELECT universe_kind FROM campaigns WHERE id=?',[id]);s.event=createEvent(id,s.chapter,now,s.history.at(-1)?.effect,row.universe_kind==='custom');}
     else return false;
     await save(db,id,s,s.event?.deadline??s.nextAt);return true;
    });if(changed)await ctx.notify(id);
   }catch(e){console.error('Intelligence campaign tick failed',e);}}
  }catch(e){console.error('Intelligence scheduler failed',e);}finally{running=false;}
 }
 return ()=>{void tick();setInterval(()=>void tick(),60000).unref();};
}
