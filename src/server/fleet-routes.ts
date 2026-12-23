import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {pool} from './db.js';
import {transaction,lockedStore,writeBalance} from './asset-routes.js';
import {nextBalance} from './asset-rules.js';
import {planState} from './plan-db.js';
import {accessRules} from '../shared/plans.js';
import type {Campaign,User,ShipStats,Sheet,GalaxyRoute} from '../shared/model.js';
import type {FleetView,FleetLog,FleetShip} from '../shared/fleets.js';
import {createFleet,fleetAction,requireFleet,canManageFleet,fleetLocation,readyFleet,moveFleet,fleetMission,serviceFleet,type OperationalShip} from './fleet-rules.js';
import {recordTravelEvent} from './ship-operations.js';
type DB=PoolConnection|typeof pool;
type Ctx={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string,privateToGm?:boolean,ownerId?:string|null)=>Promise<void>};
const day=()=>new Date().toISOString().slice(0,10);
const parse=<T>(v:any):T=>typeof v==='string'?JSON.parse(v):v;
async function rights(db:DB,cid:string,u:User){
 const p=await planState(db,cid),[c]=await db.query('SELECT created_by FROM campaigns WHERE id=?',[cid]);
 const member=p.members.find(m=>m.user_id===u.id),gms=p.members.filter(m=>['gm','assistant_gm'].includes(m.role)).sort((a,b)=>a.user_id===c.created_by?-1:b.user_id===c.created_by?1:a.user_id.localeCompare(b.user_id)),players=p.members.filter(m=>m.role==='player'||m.player_mode).sort((a,b)=>a.user_id.localeCompare(b.user_id));
 return {gm:(u.isAdmin||gms[0]?.user_id===u.id)&&!member?.player_mode,player:players.slice(0,accessRules(p.tier).players).some(m=>m.user_id===u.id)&&!(p.mode==='manual'&&!p.gms),automatic:p.automatic,paused:p.mode==='automatic'&&!p.automatic};
}
type Rights=Awaited<ReturnType<typeof rights>>;
export type Vessel=OperationalShip & {name:string;site:string|null;siteKind:string|null;ownerUser:string|null;ownerActive:boolean;fleetId:string|null;serviceUsed:boolean;missionUsed:boolean};
export async function vessels(db:DB,cid:string,today:string,lock=false):Promise<Vessel[]>{
 const rows=await db.query("SELECT s.id,s.name,s.status,s.stats,s.location_id,ch.owner_id,ch.status AS owner_status,l.name AS site,l.kind AS site_kind,l.hidden,l.archived,fs.fleet_id, EXISTS(SELECT 1 FROM galactic_fleet_daily d WHERE d.ship_id=s.id AND d.day_key=? AND d.kind='service') AS serviced, EXISTS(SELECT 1 FROM galactic_fleet_daily d WHERE d.ship_id=s.id AND d.day_key=? AND d.kind='mission') AS missioned FROM ships s LEFT JOIN characters ch ON ch.id=s.owner_character_id AND ch.campaign_id=s.campaign_id LEFT JOIN galaxy_locations l ON l.id=s.location_id AND l.campaign_id=s.campaign_id LEFT JOIN galactic_fleet_ships fs ON fs.ship_id=s.id WHERE s.campaign_id=? ORDER BY s.name"+(lock?' FOR UPDATE':''),[today,today,cid]);
 const crew=await db.query("SELECT s.id AS ship_id,ch.id,ch.sheet FROM ships s JOIN characters ch ON ch.campaign_id=s.campaign_id AND ch.status='active' AND (s.owner_character_id=ch.id OR EXISTS(SELECT 1 FROM ship_crew sc WHERE sc.ship_id=s.id AND sc.character_id=ch.id)) WHERE s.campaign_id=?",[cid]);
 const ops=await db.query('SELECT ship_id,payload FROM ship_operations WHERE campaign_id=?',[cid]),battles=new Set(ops.filter((r:any)=>parse<any>(r.payload).battle?.status==='active').map((r:any)=>r.ship_id));
 const crewMap=new Map<string,string[]>();for(const r of crew){if(parse<Sheet>(r.sheet).health<=0)continue;const a=crewMap.get(r.ship_id)??[];a.push(r.id);crewMap.set(r.ship_id,a);}
 return rows.map((r:any)=>({id:r.id,name:r.name,status:r.status,stats:parse<ShipStats>(r.stats),locationId:r.location_id,visible:!!r.site&&!r.hidden&&!r.archived,site:r.site,siteKind:r.site_kind,ownerUser:r.owner_id,ownerActive:r.owner_status==='active',fleetId:r.fleet_id,serviceUsed:!!r.serviced,missionUsed:!!r.missioned,crewIds:crewMap.get(r.id)??[],battle:battles.has(r.id)}));
}
const own=(s:Vessel,u:User)=>s.ownerActive&&s.ownerUser===u.id;
const viewShip=(s:Vessel,gm:boolean):FleetShip=>({id:s.id,name:s.name,status:s.status,siteId:gm||s.visible?s.locationId:null,site:gm||s.visible?s.site:null,stats:s.stats,crewCount:s.crewIds.length,fleetId:s.fleetId,serviceUsed:s.serviceUsed,missionUsed:s.missionUsed});
function allowed(a:Rights,u:User,commander:any,ships:Vessel[],funding:string){return canManageFleet(a.gm,a.player,a.automatic,a.paused,commander?.owner_id===u.id&&commander?.status==='active',ships.every(s=>own(s,u)),funding);}
async function characters(db:DB,cid:string){return db.query('SELECT id,name,owner_id,status,sheet FROM characters WHERE campaign_id=? ORDER BY name',[cid]);}
function roster(all:Vessel[],ids:string[],fleetId:string|null,commander:string){
 const ships=ids.map(id=>all.find(s=>s.id.toLowerCase()===id.toLowerCase()));
 requireFleet(ships.every(Boolean),'Ship not found in campaign',404);const selected=ships as Vessel[];
 requireFleet(selected.every(s=>!s.fleetId||s.fleetId===fleetId),'A ship already belongs to another fleet');
 readyFleet(selected,commander,true);return selected;
}
async function setRoster(db:PoolConnection,id:string,ships:Vessel[]){
 await db.query('DELETE FROM galactic_fleet_ships WHERE fleet_id=?',[id]);
 for(const s of ships)await db.query('INSERT INTO galactic_fleet_ships(ship_id,fleet_id) VALUES(?,?)',[s.id,id]);
}
async function ledger(db:PoolConnection,c:Campaign,u:User,ref:string,treasury:number,delta:number,note:string){
 if(!delta)return;
 const s=await lockedStore(db,c,ref,treasury);requireFleet(ref==='treasury'||s.status==='active','Funding character is unavailable');
 const balance=nextBalance(s.balance,delta);await writeBalance(db,c,ref,balance);
 await db.query('INSERT INTO credit_transactions(campaign_id,request_id,actor_id,kind,from_ref,to_ref,from_name,to_name,amount,from_balance,to_balance,note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',[c.id,randomUUID(),u.id,delta<0?'expense':'deposit',delta<0?ref:null,delta>0?ref:null,delta<0?s.name:null,delta>0?s.name:null,Math.abs(delta),delta<0?balance:null,delta>0?balance:null,note.slice(0,300)]);
}
const routeRow=(r:any):GalaxyRoute=>({id:r.id,name:r.name,originId:r.origin_id,destinationId:r.destination_id,hours:Number(r.hours),fuelCost:Number(r.fuel_cost),hidden:!!r.hidden,active:!!r.active,revision:Number(r.revision)});
async function visibleRoutes(db:DB,cid:string):Promise<GalaxyRoute[]>{return (await db.query("SELECT r.* FROM galaxy_routes r JOIN galaxy_locations a ON a.id=r.origin_id AND a.campaign_id=r.campaign_id JOIN galaxy_locations b ON b.id=r.destination_id AND b.campaign_id=r.campaign_id WHERE r.campaign_id=? AND r.hidden=FALSE AND r.active=TRUE AND a.hidden=FALSE AND a.archived=FALSE AND b.hidden=FALSE AND b.archived=FALSE ORDER BY r.name",[cid])).map(routeRow);}
async function usage(db:PoolConnection,ships:Vessel[],today:string,kind:'mission'|'service'){
 requireFleet(ships.every(s=>kind==='mission'?!s.missionUsed:!s.serviceUsed),'A ship already used this daily operation');
 for(const s of ships)await db.query('INSERT INTO galactic_fleet_daily(ship_id,day_key,kind) VALUES(?,?,?)',[s.id,today,kind]);
}
export function registerFleets(app:Express,ctx:Ctx){
 const path='/api/campaigns/:id/fleets',route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req);return {u,c:await ctx.campaign(u,req.params.id)};};
 app.get(path,route(async(req,res)=>{
  const {u,c}=await guard(req),a=await rights(pool,c.id,u),today=day();requireFleet(a.gm||a.player,'Insufficient permissions',403);
  const ships=await vessels(pool,c.id,today),chars=await characters(pool,c.id),rows=await pool.query('SELECT * FROM galactic_fleets WHERE campaign_id=? ORDER BY archived,name',[c.id]),fleets:FleetView['fleets']=[];
  for(const f of rows){const commander=chars.find((ch:any)=>ch.id===f.commander_id),members=ships.filter(s=>s.fleetId===f.id);
   if(!a.gm&&!(commander?.owner_id===u.id&&members.every(s=>own(s,u))))continue;
   fleets.push({id:f.id,name:f.name,commanderId:f.commander_id,commander:commander?.name??'Unavailable',funding:f.funding,revision:Number(f.revision),archived:!!f.archived,ships:members.map(s=>viewShip(s,a.gm)),canManage:!f.archived&&allowed(a,u,commander,members,f.funding),locationId:fleetLocation(members),log:parse<FleetLog[]>(f.payload)});
  }
  res.json({day:today,fleets,eligibleShips:ships.filter(s=>a.gm||own(s,u)).map(s=>viewShip(s,a.gm)),commanders:chars.filter((ch:any)=>ch.status==='active'&&(a.gm||ch.owner_id===u.id)).map((ch:any)=>({id:ch.id,name:ch.name})),routes:await visibleRoutes(pool,c.id),canCreate:!a.paused&&(a.gm||a.automatic&&a.player),gm:a.gm,automaticPaused:a.paused} satisfies FleetView);
 }));
 app.post(path,route(async(req,res)=>{
  const {u,c}=await guard(req),b=createFleet.parse(req.body),id=randomUUID(),today=day();
  await transaction(c.id,async db=>{
   const a=await rights(db,c.id,u);requireFleet(!a.paused&&(a.gm||a.automatic&&a.player),'Insufficient permissions',403);
   const chars=await characters(db,c.id),commander=chars.find((ch:any)=>ch.id.toLowerCase()===b.commanderId.toLowerCase());
   requireFleet(commander?.status==='active','Choose an active commander');
   const all=await vessels(db,c.id,today,true),ships=roster(all,b.shipIds,null,commander.id);
   requireFleet(allowed(a,u,commander,ships,b.funding),'Insufficient permissions',403);
   const [count]=await db.query('SELECT COUNT(*) AS n FROM galactic_fleets WHERE campaign_id=? AND archived=FALSE',[c.id]);requireFleet(Number(count.n)<50,'Maximum 50 active fleets');
   await db.query('INSERT INTO galactic_fleets(id,campaign_id,commander_id,name,funding,payload) VALUES(?,?,?,?,?,?)',[id,c.id,commander.id,b.name,b.funding,JSON.stringify([{day:today,message:'Fleet established'}])]);await setRoster(db,id,ships);
  });await ctx.notify(c.id);res.status(201).json({id});
 }));
 app.post(path+'/:fleetId',route(async(req,res)=>{
  const {u,c}=await guard(req),id=z.string().uuid().parse(req.params.fleetId),b=fleetAction.parse(req.body),today=day();
  const result=await transaction(c.id,async(db,treasury)=>{
   const a=await rights(db,c.id,u);requireFleet(!a.paused&&(a.gm||a.automatic&&a.player),'Insufficient permissions',403);
   const [f]=await db.query('SELECT * FROM galactic_fleets WHERE id=? AND campaign_id=? FOR UPDATE',[id,c.id]);requireFleet(f,'Fleet not found',404);
   const all=await vessels(db,c.id,today,true),ships=all.filter(s=>s.fleetId===f.id),chars=await characters(db,c.id),commander=chars.find((ch:any)=>ch.id===f.commander_id);
   requireFleet(allowed(a,u,commander,ships,f.funding),'Insufficient permissions',403);requireFleet(!f.archived,'Fleet is archived');requireFleet(Number(f.revision)===b.revision,'Fleet changed; reload');
   let message='',commanderId=f.commander_id,archived=false,missionCheck:FleetLog['check'];
   const ref=f.funding==='treasury'?'treasury':f.commander_id;
   switch(b.action){
    case 'roster':{
     const next=chars.find((ch:any)=>ch.id.toLowerCase()===b.commanderId.toLowerCase());requireFleet(next?.status==='active','Choose an active commander');
     const selected=roster(all,b.shipIds,f.id,next.id);requireFleet(allowed(a,u,next,selected,f.funding),'Insufficient permissions',403);
     // Shared funding can change commander; character-funded fleets keep the original wallet.
     requireFleet(f.funding==='treasury'||next.id===f.commander_id,'Character-funded fleet commander is fixed');
     await setRoster(db,f.id,selected);commanderId=next.id;message='Fleet roster updated';break;
    }
    case 'archive':await db.query('DELETE FROM galactic_fleet_ships WHERE fleet_id=?',[f.id]);archived=true;message='Fleet disbanded; ships retained';break;
    case 'travel':{
     requireFleet(commander?.status==='active','Commander unavailable');
     const r=(await visibleRoutes(db,c.id)).find(x=>x.id===b.routeId);requireFleet(r,'Route unavailable',404);
     const moves=moveFleet(ships,commander.id,r);
     for(const m of moves){const s=ships.find(x=>x.id===m.id)!;await db.query("UPDATE ships SET location_id=?,status='docked',stats=?,revision=revision+1 WHERE id=? AND campaign_id=?",[m.destination,JSON.stringify({...s.stats,fuel:m.fuel}),s.id,c.id]);await db.query("INSERT INTO ship_events(campaign_id,ship_id,actor_id,action,from_location,to_location,route_id,route_name,hours,fuel_cost) VALUES(?,?,?,'travel',?,?,?,?,?,?)",[c.id,s.id,u.id,s.locationId,m.destination,r.id,r.name,r.hours,r.fuelCost]);await recordTravelEvent(db,c.id,s.id);}
     message='Fleet journey: '+r.name+' · '+r.hours+'h';break;
    }
    case 'mission':{
     requireFleet(commander?.status==='active','Commander unavailable');requireFleet(b.manualDie===undefined||a.gm,'Only the GM may record a physical die',403);
     const m=fleetMission(ships,commander.id,parse<Sheet>(commander.sheet),b.kind,b.manualDie);
     await usage(db,ships,today,'mission');await ledger(db,c,u,ref,treasury,m.reward,'Fleet '+f.name+' '+b.kind+' reward');
     for(const s of m.ships)await db.query('UPDATE ships SET stats=?,revision=revision+1 WHERE id=? AND campaign_id=?',[JSON.stringify(s.stats),s.id,c.id]);
     missionCheck=m.result;message=b.kind+' mission: '+(m.result.passed?'success · +'+m.reward+' cr':'failed')+' · 1 fuel per vessel';break;
    }
    case 'service':{
     requireFleet(commander?.status==='active','Commander unavailable');requireFleet(ships.every(s=>s.siteKind==='station'||s.siteKind==='planet'),'Service requires a station or planet');
     const m=serviceFleet(ships,commander.id);await usage(db,ships,today,'service');await ledger(db,c,u,ref,treasury,-m.cost,'Fleet '+f.name+' service');
     for(const s of m.ships)await db.query("UPDATE ships SET stats=?,status=IF(status='damaged','docked',status),revision=revision+1 WHERE id=? AND campaign_id=?",[JSON.stringify(s.stats),s.id,c.id]);
     message='Fleet serviced · -'+m.cost+' cr';break;
    }
   }
   const log: FleetLog[]=[{day:today,message,...(missionCheck?{check:missionCheck}:{})},...parse<FleetLog[]>(f.payload)].slice(0,60);
   await db.query('UPDATE galactic_fleets SET commander_id=?,revision=revision+1,archived=?,payload=? WHERE id=? AND campaign_id=?',[commanderId,archived,JSON.stringify(log),f.id,c.id]);
   return {ok:true,check:missionCheck,message};
  });await ctx.notify(c.id);res.json(result);
 }));
}
