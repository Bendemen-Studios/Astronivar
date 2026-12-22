import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {randomUUID,randomInt} from 'node:crypto';
import {z} from 'zod';
import {pool} from './db.js';
import {transaction} from './asset-routes.js';
import {planState} from './plan-db.js';
import {accessRules} from '../shared/plans.js';
import {canManage,canPlay,type Campaign,type User,type Sheet,type ShipStats} from '../shared/model.js';
import {stations,shipUpgrades,type ShipOperations,type ShipOperationsView} from '../shared/ship-operations.js';
import {GalaxyError,revisionSchema,routeEndpoints} from './galaxy-rules.js';
import {newOperations,moveCrew,requireStation,check,addParts,install,repair,spaceEvent,startBattle,battleAction,enemyRound,actionStations,discovery,log,DAY,crewCanControl} from './ship-operations-rules.js';
type DB=PoolConnection|typeof pool;
type Ctx={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string)=>Promise<void>};
const parse=<T>(v:any):T=>typeof v==='string'?JSON.parse(v):v;
const need=(ok:unknown,message='Insufficient permissions',status=403)=>{if(!ok)throw new GalaxyError(status,message);};
export async function readOperations(db:DB,cid:string,sid:string):Promise<ShipOperations>{
 const [r]=await db.query('SELECT payload FROM ship_operations WHERE campaign_id=? AND ship_id=?',[cid,sid]);return r?parse(r.payload):newOperations();
}
async function saveOperations(db:DB,cid:string,sid:string,state:ShipOperations){await db.query('INSERT INTO ship_operations(ship_id,campaign_id,payload) VALUES(?,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)',[sid,cid,JSON.stringify(state)]);}
export async function ensureNoSpaceBattle(db:DB,cid:string,sid:string){need((await readOperations(db,cid,sid)).battle?.status!=='active','Finish space combat first',409);}
export async function recordTravelEvent(db:DB,cid:string,sid:string){
 const s=await readOperations(db,cid,sid);
 if(!s.event&&randomInt(3)===0){const [row]=await db.query('SELECT universe_kind FROM campaigns WHERE id=?',[cid]);s.event=spaceEvent(row.universe_kind==='custom');log(s,s.event.title+' detected during journey');await saveOperations(db,cid,sid,s);}
}
async function readShip(db:DB,c:Campaign,u:User,id:string,lock=false){
 const [ship]=await db.query('SELECT s.* FROM ships s WHERE s.campaign_id=? AND s.id=?'+(lock?' FOR UPDATE':''),[c.id,id]);need(ship,'Ship not found',404);
 const crew=await db.query("SELECT ch.id,ch.name,ch.owner_id,ch.sheet,ch.status FROM characters ch WHERE ch.campaign_id=? AND (ch.id=? OR EXISTS(SELECT 1 FROM ship_crew sc WHERE sc.ship_id=? AND sc.character_id=ch.id)) ORDER BY ch.name",[c.id,ship.owner_character_id,id]);
 need(canManage(c.role)||ship.owner_character_id===null||(c.role==='player'&&crew.some((x:any)=>x.owner_id===u.id)),'Ship not found',404);
 const [location]=ship.location_id?await db.query('SELECT * FROM galaxy_locations WHERE campaign_id=? AND id=?',[c.id,ship.location_id]):[];
 return {ship,crew,location,publicLocation:!!location&&!location.hidden&&!location.archived};
}
// Recheck plan seats under the same lock as mutations; do not rely on stale client roles.
async function currentRole(db:DB,c:Campaign,u:User){
 const p=await planState(db,c.id),[owner]=await db.query('SELECT created_by FROM campaigns WHERE id=?',[c.id]);
 const member=p.members.find(m=>m.user_id===u.id),gms=p.members.filter(m=>['gm','assistant_gm'].includes(m.role)).sort((a,b)=>a.user_id===owner.created_by?-1:b.user_id===owner.created_by?1:a.user_id.localeCompare(b.user_id));
 const players=p.members.filter(m=>m.role==='player'||m.player_mode).sort((a,b)=>a.user_id.localeCompare(b.user_id));
 const gm=u.isAdmin&&!member?.player_mode||gms[0]?.user_id===u.id&&!member?.player_mode;
 const player=(p.mode!=='manual'||p.gms>0)&&players.slice(0,accessRules(p.tier).players).some(m=>m.user_id===u.id);
 return {p,gm,player};
}
const charId=z.string().uuid(),base={revision:revisionSchema},actor={...base,characterId:charId};
const actionSchema=z.discriminatedUnion('action',[
 z.object({...actor,action:z.literal('move'),station:z.enum(stations)}).strict(),
 z.object({...actor,action:z.literal('scan')}).strict(),
 z.object({...actor,action:z.literal('repair')}).strict(),
 z.object({...actor,action:z.literal('upgrade'),upgrade:z.enum(shipUpgrades)}).strict(),
 z.object({...actor,action:z.literal('event'),id:charId,choice:z.number().int().min(0).max(1)}).strict(),
 z.object({...actor,action:z.literal('battle'),move:z.enum(['fire','evade','restore','retreat'])}).strict(),
 z.object({...actor,action:z.literal('startBattle')}).strict(),
 z.object({...actor,action:z.literal('endRound')}).strict(),
 z.object({...base,action:z.literal('abortBattle')}).strict(),
 z.object({...base,action:z.literal('gmStart')}).strict(),
 z.object({...base,action:z.literal('gmRound')}).strict(),
 z.object({...base,action:z.literal('provision'),parts:z.number().int().min(1).max(20)}).strict()
]);
export function registerShipOperations(app:Express,ctx:Ctx){
 const path='/api/campaigns/:id/ships/:shipId/operations',route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req);const c=await ctx.campaign(u,req.params.id);return {u,c,id:charId.parse(req.params.shipId)};};
 app.get(path,route(async(req,res)=>{
  const {u,c,id}=await guard(req),{ship,crew,publicLocation}=await readShip(pool,c,u,id),s=await readOperations(pool,c.id,id),p=await planState(pool,c.id);
  const roster=crew.filter((x:any)=>x.status==='active').map((x:any)=>({id:x.id,name:x.name,station:s.positions[x.id]??'Crew quarters',mine:canPlay(c.role)&&crewCanControl(u.id,canManage(c.role),x)&&parse<Sheet>(x.sheet).health>0}));
  // Do not expose obsolete crew IDs left in stored history.
  const positions=Object.fromEntries(roster.map((x:any)=>[x.id,x.station]));
  const view:ShipOperationsView={state:{...s,positions},revision:Number(ship.revision),automatic:p.automatic,mode:p.mode,canManage:canManage(c.role),crew:roster,publicLocation,canOperate:canPlay(c.role)&&(p.mode==='manual'?p.gms>0:p.automatic)&&!['retired','destroyed'].includes(ship.status)&&publicLocation};
  res.json(view);
 }));
 app.post(path,route(async(req,res)=>{
  const {u,c,id}=await guard(req),b=actionSchema.parse(req.body);need(canPlay(c.role));
  const result=await transaction(c.id,async db=>{
   const {p,gm,player}=await currentRole(db,c,u);need(gm||player);
   const {ship,crew,location,publicLocation}=await readShip(db,c,u,id,true),s=await readOperations(db,c.id,id),stats=parse<ShipStats>(ship.stats);
   need(Number(ship.revision)===b.revision,'Ship changed; reopen before saving',409);
   const inBattle=s.battle?.status==='active';
   need(!['destroyed','retired'].includes(ship.status)||b.action==='abortBattle','Ship unavailable',409);
   if(b.action==='abortBattle'){need(gm&&inBattle);s.battle!.status='retreated';log(s,'Combat ended by GM');}
   else if(b.action==='gmStart'||b.action==='gmRound'){need(gm&&p.mode==='manual'&&p.gms>0&&publicLocation,'Manual GM with public ship required');if(b.action==='gmStart')startBattle(s,stats,c.universeKind==='custom');else enemyRound(s,stats);}
   else if(b.action==='provision'){need(gm&&p.mode==='manual'&&!inBattle,'Manual GM only, outside combat');addParts(s,b.parts);log(s,'GM provisioned '+b.parts+' salvage parts');}
   else{
    need(publicLocation,'Ship must be at a public active location',409);
    need(p.mode==='manual'?p.gms>0:p.automatic,'Automatic mode requires an active AI-enabled plan');
    const ch=crew.find((x:any)=>x.id===b.characterId&&crewCanControl(u.id,gm,x));need(ch,'Choose your own active crew member');
    const sheet=parse<Sheet>(ch.sheet);need(sheet.health>0,'Crew member incapacitated',409);
    // Prune old roster entries so state remains bounded.
    s.positions=Object.fromEntries(crew.filter((x:any)=>x.status==='active'&&s.positions[x.id]).map((x:any)=>[x.id,s.positions[x.id]]));
    const manageAction=gm||p.automatic;
    if(b.action==='move')moveCrew(s,ch.id,b.station);
    else if(b.action==='battle'){requireStation(s,ch.id,actionStations[b.move]);battleAction(s,stats,b.move,sheet);}
    else if(b.action==='endRound'){need(manageAction,'Only the GM may resolve enemy rounds in manual mode');enemyRound(s,stats);}
    else{
     need(!inBattle,'Finish space combat first',409);
     if(b.action==='startBattle'){need(manageAction,'Only the GM may start combat in manual mode');need(gm||Date.now()-(s.lastBattle||0)>=15*60000,'Wait 15 minutes between initiated encounters',409);requireStation(s,ch.id,'Bridge');startBattle(s,stats,c.universeKind==='custom');}
     else if(b.action==='repair'){requireStation(s,ch.id,'Engineering');need(['docked','damaged'].includes(ship.status),'Dock before repairing',409);repair(s,stats);}
     else if(b.action==='upgrade'){requireStation(s,ch.id,'Engineering');need(ship.status==='docked','Dock before upgrading',409);install(s,b.upgrade);}
     else if(b.action==='event'){
      requireStation(s,ch.id,'Bridge');need(s.event?.id===b.id,'Space event changed',409);const e=s.event!;
      if(b.choice===0){
       if(!e.reward){need(manageAction,'Only the GM may initiate combat in manual mode');need(gm||Date.now()-(s.lastBattle||0)>=15*60000,'Wait 15 minutes between initiated encounters',409);startBattle(s,stats,c.universeKind==='custom');}
       else{const roll=check(sheet,'Piloting',12);if(roll.passed)addParts(s,e.reward);log(s,e.title+' · d20 '+roll.total+' vs '+roll.dc+(roll.passed?' · +'+e.reward+' salvage':' · no salvage recovered'));}
      }else log(s,e.title+' · crew continued safely');
      s.event=null;
     }else if(b.action==='scan'){
      requireStation(s,ch.id,'Sensors');need(stats.hull>0&&stats.fuel>0,'Operational hull and one fuel required',409);const now=Date.now();need(now-s.lastScan>=DAY,'Scan available once per 24 hours',409);
      stats.fuel--;s.lastScan=now;const roll=check(sheet,'Perception',12,s.upgrades.includes('Long-range scanner')?2:0);
      if(roll.passed){
       const d=discovery(id,now,{x:Number(location.x),y:Number(location.y)}),lid=randomUUID();
       const inserted=await db.query("INSERT IGNORE INTO galaxy_locations(id,campaign_id,name,kind,region,x,y,description,hidden,archived) VALUES(?,?,?,'planet','Uncharted Frontier',?,?,?,FALSE,FALSE)",[lid,c.id,d.name,d.x,d.y,d.description]);
       if(Number(inserted.affectedRows)){const [a,b]=routeEndpoints(location.id,lid);await db.query('INSERT INTO galaxy_routes(id,campaign_id,origin_id,destination_id,name,hours,fuel_cost,hidden,active) VALUES(?,?,?,?,?,6,2,FALSE,TRUE)',[randomUUID(),c.id,a,b,'Survey route to '+d.name]);s.discoveries=[...s.discoveries,{name:d.name,at:now}].slice(-50);addParts(s,2);log(s,'Discovered '+d.name+' · d20 '+roll.total+' vs '+roll.dc+' · +2 salvage');}
       else log(s,'Survey rediscovered an existing world');
      }else log(s,'Survey inconclusive · d20 '+roll.total+' vs '+roll.dc);
      if(!s.event)s.event=spaceEvent(c.universeKind==='custom');
     }
    }
   }
   const status=stats.hull===0&&['battle','endRound','gmRound'].includes(b.action)?'damaged':b.action==='repair'&&ship.status==='damaged'?'docked':ship.status;
   await db.query('UPDATE ships SET stats=?,status=?,revision=revision+1 WHERE campaign_id=? AND id=?',[JSON.stringify(stats),status,c.id,id]);
   await saveOperations(db,c.id,id,s);return {ok:true};
  });await ctx.notify(c.id);res.json(result);
 }));
}
