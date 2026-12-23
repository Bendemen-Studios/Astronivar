import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {pool} from './db.js';
import {transaction} from './asset-routes.js';
import {readPolitics,savePolitics,politicsContext} from './politics-routes.js';
import {vessels} from './fleet-routes.js';
import {fleetLocation,readyFleet} from './fleet-rules.js';
import {canGovern,dayAt,needPolitics} from './politics-rules.js';
import {warAction,applyWarfare,warReady,activeBlockade,type WarFleet} from './warfare-rules.js';
import {freshWarfare,type WarfareView} from '../shared/warfare.js';
import type {PoliticalState} from '../shared/politics.js';
import type {Campaign,User} from '../shared/model.js';
type DB=PoolConnection|typeof pool;
type Ctx={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string)=>Promise<void>};
async function warFleets(db:DB,cid:string,s:PoliticalState,u:User,gm:boolean,lock=false){
 const rows=await db.query("SELECT f.id,f.name,f.commander_id,f.funding,ch.owner_id,ch.status FROM galactic_fleets f LEFT JOIN characters ch ON ch.id=f.commander_id AND ch.campaign_id=f.campaign_id WHERE f.campaign_id=? AND f.archived=FALSE",[cid]);
 const ships=await vessels(db,cid,dayAt(),lock),out:WarFleet[]=[];
 for(const r of rows){const governmentId=s.fleetAssignments[r.id];if(!governmentId||r.status!=='active')continue;
 const members=ships.filter(x=>x.fleetId===r.id);if(!members.length)continue;
 const ownerUser=r.funding==='commander'&&r.owner_id&&members.every(v=>v.ownerActive&&v.ownerUser===r.owner_id)?String(r.owner_id):null;
 out.push({id:r.id,name:r.name,commanderId:r.commander_id,governmentId,commandable:gm||ownerUser===u.id,ownerUser,ships:members});
 }return out;
}
// Market blockades only apply while the fleet is still affiliated, operational and present.
// No fallback to a hidden/archived location or uncrewed vessel is allowed.
export async function enforceWarBlockade(db:PoolConnection,cid:string,p:PoliticalState,site:string,character:string){
 const b=activeBlockade(p,site,character,dayAt());if(!b)return;
 const [f]=await db.query("SELECT f.commander_id FROM galactic_fleets f JOIN characters c ON c.id=f.commander_id AND c.campaign_id=f.campaign_id WHERE f.id=? AND f.campaign_id=? AND f.archived=FALSE AND c.status='active'",[b.fleetId,cid]);if(!f)return;
 const ships=(await vessels(db,cid,dayAt())).filter(s=>s.fleetId===b.fleetId);let present=false;try{present=readyFleet(ships,f.commander_id)===site;}catch{}
 needPolitics(!present,'Military blockade blocks this market trade',403);
}
export function registerWarfare(app:Express,ctx:Ctx){
 const path='/api/campaigns/:id/warfare',route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req);return {u,c:await ctx.campaign(u,req.params.id)};};
 app.get(path,route(async(req,res)=>{
  const {u,c}=await guard(req),{revision,state:p}=await readPolitics(pool,c.id),{ctx:a,locations}=await politicsContext(pool,c.id,u);needPolitics(a.gm||a.player,'Insufficient permissions',403);
  const s=p.warfare??freshWarfare(),day=dayAt(),fleets=await warFleets(pool,c.id,p,u,a.gm);
  const result:WarfareView={revision,day,gm:a.gm,paused:a.paused||!a.gm&&!a.automatic,governments:p.governments.map(g=>({id:g.id,name:g.name,color:g.color,treasury:g.treasury,canGovern:canGovern(g,a)})),sites:locations.map((l:any)=>({id:l.id,name:l.name,x:Number(l.x),y:Number(l.y),governmentId:p.territories[l.id]??null,fortification:s.fortifications[l.id]??0})),fleets:fleets.flatMap(f=>{const siteId=fleetLocation(f.ships);if(!siteId)return [];return [{id:f.id,name:f.name,governmentId:f.governmentId,siteId,shipCount:f.ships.length,canCommand:f.commandable,ready:warReady(f,siteId)&&(s.usageDay!==day||f.ships.every(v=>!s.usedShips.includes(v.id)))}];}),wars:s.wars,operations:s.operations.filter(o=>a.gm||a.sites.has(o.siteId)).map(o=>({...o,authorizedBy:null,shipIds:[],status:o.status==='pending'&&o.day!==day?'cancelled':o.status})),blockades:s.blockades.filter(b=>b.day===day&&a.sites.has(b.siteId)&&p.fleetAssignments[b.fleetId]===b.governmentId&&fleets.some(f=>{if(f.id!==b.fleetId)return false;try{return readyFleet(f.ships,f.commanderId)===b.siteId;}catch{return false;}})),events:s.events};
  res.json(result);
 }));
 app.post(path,route(async(req,res)=>{
  const {u,c}=await guard(req),b=warAction.parse(req.body);
  await transaction(c.id,async db=>{
   const {revision,state}=await readPolitics(db,c.id,true),{ctx:a}=await politicsContext(db,c.id,u);needPolitics(revision===b.revision,'Politics changed; reload');
   const fleets=await warFleets(db,c.id,state,u,a.gm,true),result=applyWarfare(state,b,{...a,warFleets:fleets});
   for(const v of result.changes){await db.query('UPDATE ships SET stats=?,status=?,revision=revision+1 WHERE id=? AND campaign_id=?',[JSON.stringify(v.stats),v.status,v.id,c.id]);}
   // Increment fleet revisions and record a log for every affected roster.
   for(const f of fleets.filter(f=>f.ships.some(v=>result.changes.some(x=>x.id===v.id)))){const [r]=await db.query('SELECT payload FROM galactic_fleets WHERE id=? AND campaign_id=? FOR UPDATE',[f.id,c.id]);const old=typeof r.payload==='string'?JSON.parse(r.payload):r.payload;await db.query('UPDATE galactic_fleets SET revision=revision+1,payload=? WHERE id=? AND campaign_id=?',[JSON.stringify([{day:dayAt(),message:'Galactic warfare: '+b.action},...old].slice(0,60)),f.id,c.id]);}
   await savePolitics(db,c.id,result.state);
  });await ctx.notify(c.id);res.json({ok:true});
 }));
}
