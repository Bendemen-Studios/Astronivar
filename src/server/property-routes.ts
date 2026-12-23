import {collectPoliticalTax} from './politics-routes.js';
import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {pool} from './db.js';
import {transaction,lockedStore,writeBalance,stores} from './asset-routes.js';
import {nextBalance} from './asset-rules.js';
import {planState} from './plan-db.js';
import {accessRules} from '../shared/plans.js';
import type {Campaign,User} from '../shared/model.js';
import {holdings,type HoldingKind,type HoldingState,type HoldingsView} from '../shared/property.js';
import {createHolding,holdingAction,freshHolding,dayAt,nextDay,need,validSite,canManageHolding,applyHolding,type HoldingAction} from './property-rules.js';
type DB=PoolConnection|typeof pool;
type Ctx={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string,privateToGm?:boolean,ownerId?:string|null)=>Promise<void>};
async function rights(db:DB,cid:string,u:User){
 const p=await planState(db,cid),[c]=await db.query('SELECT created_by FROM campaigns WHERE id=?',[cid]);
 const member=p.members.find(m=>m.user_id===u.id),gms=p.members.filter(m=>['gm','assistant_gm'].includes(m.role)).sort((a,b)=>a.user_id===c.created_by?-1:b.user_id===c.created_by?1:a.user_id.localeCompare(b.user_id)),players=p.members.filter(m=>m.role==='player'||m.player_mode).sort((a,b)=>a.user_id.localeCompare(b.user_id));
 return {p,gm:(u.isAdmin||gms[0]?.user_id===u.id)&&!member?.player_mode,player:players.slice(0,accessRules(p.tier).players).some(m=>m.user_id===u.id)&&!(p.mode==='manual'&&!p.gms),paused:p.mode==='automatic'&&!p.automatic};
}
const owns=(r:any,u:User)=>r.owner_user===u.id&&r.owner_status==='active';
const manage=(a:Awaited<ReturnType<typeof rights>>,owns:boolean)=>canManageHolding(a.gm,a.player,a.p.automatic,a.paused,owns);
const sql="SELECT h.*,l.name AS site,l.kind AS site_kind,l.hidden,l.archived AS site_archived,ch.owner_id AS owner_user,ch.status AS owner_status FROM galactic_holdings h LEFT JOIN galaxy_locations l ON l.id=h.location_id AND l.campaign_id=h.campaign_id LEFT JOIN characters ch ON ch.id=h.owner_ref AND ch.campaign_id=h.campaign_id";
const parse=(r:any):HoldingState=>typeof r.payload==='string'?JSON.parse(r.payload):r.payload;
const visibleSite=(r:any)=>!!r.site&&!r.hidden&&!r.site_archived&&validSite(r.kind,r.site_kind);
async function ledger(db:PoolConnection,c:Campaign,u:User,s:Awaited<ReturnType<typeof lockedStore>>,balance:number,delta:number,note:string){
 if(!delta)return;
 await writeBalance(db,c,s.ref,balance);
 await db.query('INSERT INTO credit_transactions(campaign_id,request_id,actor_id,kind,from_ref,to_ref,from_name,to_name,amount,from_balance,to_balance,note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',[c.id,randomUUID(),u.id,delta<0?'expense':'deposit',delta<0?s.ref:null,delta>0?s.ref:null,delta<0?s.name:null,delta>0?s.name:null,Math.abs(delta),delta<0?balance:null,delta>0?balance:null,note.slice(0,300)]);
}
async function mutate(db:PoolConnection,c:Campaign,u:User,r:any,b:HoldingAction,treasury:number){
 const a=await rights(db,c.id,u);need(manage(a,owns(r,u)),'Only the GM or eligible automatic-mode owner may manage this holding',403);
 need(!r.archived,'Holding is archived');need(Number(r.revision)===b.revision,'Holding changed; reload');
 const s=await lockedStore(db,c,r.owner_ref,treasury);need(s.ref==='treasury'||s.status==='active','Owner is not active');
 if(b.action!=='liquidate'&&!(b.action==='automation'&&!b.enabled))need(visibleSite(r),'Holding location is unavailable');
 const day=dayAt(),result=applyHolding(r.kind,parse(r),b,s.balance,day);
 let actor=r.automation_actor,due=r.due_ms;
 if(b.action==='automation'){actor=b.enabled?u.id:null;due=b.enabled?(result.state.lastCycle===day?nextDay(day):Date.now()):null;}
 if(b.action==='cycle'&&actor)due=nextDay(day);
 if(result.archived){actor=null;due=null;}
 const tax=b.action==='cycle'?await collectPoliticalTax(db,c.id,r.location_id,result.delta):0;
 if(tax)result.state.log=[day+' · Political tax: -'+tax+' cr',...result.state.log].slice(0,40);
 await ledger(db,c,u,s,result.balance-tax,result.delta-tax,'Property '+r.name+': '+result.message+(tax?' · tax '+tax+' cr':''));
 await db.query('UPDATE galactic_holdings SET revision=revision+1,payload=?,archived=?,automation_actor=?,due_ms=? WHERE id=? AND campaign_id=?',[JSON.stringify(result.state),result.archived,actor,due,r.id,c.id]);
 return s.ownerId;
}
export function registerProperty(app:Express,ctx:Ctx){
 const path='/api/campaigns/:id/property',route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req);return {u,c:await ctx.campaign(u,req.params.id)};};
 app.get(path,route(async(req,res)=>{
  const {u,c}=await guard(req),a=await rights(pool,c.id,u);need(a.gm||a.player,'Insufficient permissions',403);
  const rows=await pool.query(sql+' WHERE h.campaign_id=? ORDER BY h.archived,h.name',[c.id]),locations=await pool.query('SELECT id,name,kind FROM galaxy_locations WHERE campaign_id=? AND hidden=FALSE AND archived=FALSE ORDER BY name',[c.id]);
  const accounts=(await stores(u,c)).filter(s=>s.canSpend&&(s.id==='treasury'?a.gm:s.status==='active')&&manage(a,s.id!=='treasury'));
  res.json({holdings:rows.filter((r:any)=>a.gm||r.owner_ref==='treasury'||owns(r,u)).map((r:any)=>({id:r.id,name:r.name,kind:r.kind,site:visibleSite(r)?r.site:null,ownerRef:r.owner_ref,revision:Number(r.revision),state:parse(r),archived:!!r.archived,automation:!!r.automation_actor,canManage:manage(a,owns(r,u))&&!r.archived})),locations,accounts,canBuild:manage(a,true)&&accounts.length>0,automaticPaused:a.paused,day:dayAt()} satisfies HoldingsView);
 }));
 app.post(path,route(async(req,res)=>{
  const {u,c}=await guard(req),b=createHolding.parse(req.body);
  const owner=await transaction(c.id,async(db,treasury)=>{
   const a=await rights(db,c.id,u);need(manage(a,true),'Insufficient permissions',403);const s=await lockedStore(db,c,b.owner,treasury);need(manage(a,s.ownerId===u.id&&s.status==='active'),'Insufficient permissions',403);need(s.ref==='treasury'||s.status==='active','Owner is not active');
   const [site]=await db.query('SELECT kind FROM galaxy_locations WHERE id=? AND campaign_id=? AND hidden=FALSE AND archived=FALSE',[b.site,c.id]);need(site&&validSite(b.kind,site.kind),'Choose a compatible visible location');
   const [count]=await db.query('SELECT COUNT(*) AS n FROM galactic_holdings WHERE campaign_id=? AND archived=FALSE',[c.id]);need(Number(count.n)<100,'Maximum 100 active holdings per campaign');
   const cost=holdings[b.kind].cost,balance=nextBalance(s.balance,-cost);
   const state=freshHolding();state.log=[dayAt()+' · Constructed'];
   await db.query('INSERT INTO galactic_holdings(id,campaign_id,location_id,owner_ref,name,kind,payload) VALUES(?,?,?,?,?,?,?)',[b.id,c.id,b.site,b.owner,b.name,b.kind,JSON.stringify(state)]);
   await ledger(db,c,u,s,balance,-cost,'Property construction: '+b.name);return s.ownerId;
  });
  await ctx.notify(c.id,!!owner,owner);res.status(201).json({id:b.id});
 }));
 app.post(path+'/:holdingId',route(async(req,res)=>{
  const {u,c}=await guard(req),id=z.string().uuid().parse(req.params.holdingId),b=holdingAction.parse(req.body);
  const owner=await transaction(c.id,async(db,treasury)=>{const [r]=await db.query(sql+' WHERE h.id=? AND h.campaign_id=?',[id,c.id]);need(r,'Holding not found',404);return mutate(db,c,u,r,b,treasury);});
  await ctx.notify(c.id,!!owner,owner);res.json({ok:true});
 }));
}
export function startProperty(notify:Ctx['notify']){
 let busy=false;
 const tick=async()=>{if(busy)return;busy=true;try{
  const rows=await pool.query('SELECT id,campaign_id FROM galactic_holdings WHERE archived=FALSE AND due_ms<=? ORDER BY due_ms LIMIT 100',[Date.now()]);
  for(const hint of rows){try{
   const changed=await transaction(hint.campaign_id,async(db,treasury)=>{
    const [r]=await db.query(sql+' WHERE h.id=? AND h.campaign_id=?',[hint.id,hint.campaign_id]);if(!r||r.archived||!r.automation_actor||Number(r.due_ms)>Date.now())return null;
    const [actor]=await db.query("SELECT u.id,u.email,u.name,u.is_admin FROM users u LEFT JOIN user_safety s ON s.user_id=u.id WHERE u.id=? AND COALESCE(s.state,'active')='active'",[r.automation_actor]);
    if(!actor||!visibleSite(r)){await db.query('UPDATE galactic_holdings SET due_ms=? WHERE id=?',[Date.now()+3600000,r.id]);return null;}
    const u:User={id:actor.id,name:actor.name,email:actor.email,isAdmin:!!actor.is_admin},a=await rights(db,r.campaign_id,u);
    if(!manage(a,owns(r,u))||(r.owner_ref!=='treasury'&&r.owner_status!=='active')){await db.query('UPDATE galactic_holdings SET due_ms=? WHERE id=?',[Date.now()+3600000,r.id]);return null;}
    if(parse(r).lastCycle===dayAt()){await db.query('UPDATE galactic_holdings SET due_ms=? WHERE id=?',[nextDay(dayAt()),r.id]);return null;}
    const owner=await mutate(db,{id:r.campaign_id} as Campaign,u,r,{action:'cycle',revision:Number(r.revision)},treasury);return {owner};
   });if(changed)await notify(hint.campaign_id,!!changed.owner,changed.owner);
  }catch(e){console.error('Property cycle skipped',hint.id,e instanceof Error?e.message:'error');await pool.query('UPDATE galactic_holdings SET due_ms=? WHERE id=? AND due_ms<=?',[Date.now()+3600000,hint.id,Date.now()]);}}
 }catch(e){console.error('Property scheduler failed',e);}finally{busy=false;}};
 void tick();setInterval(()=>void tick(),60000).unref();
}
