import {canBridgePilot,newOperations} from './ship-operations-rules.js';
import type {ShipOperations} from '../shared/ship-operations.js';
import type {Sheet} from '../shared/model.js';
import {ensureNoSpaceBattle,recordTravelEvent,readOperations} from './ship-operations.js';
import {planState} from './plan-db.js';
import {normalize} from './multiplayer-rules.js';
import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {randomUUID,randomInt} from 'node:crypto';
import {z} from 'zod';
import {pool} from './db.js';
import {canManage,canPlay,type Campaign,type User,type GalaxyLocation,type GalaxyRoute,type Ship,type ShipDraft,type ShipEvent,type GalaxyData} from '../shared/model.js';
import {GalaxyError,locationSchema,routeSchema,shipSchema,revisionSchema,starterLocations,starterRoutes,coreAtlas,routeEndpoints,travelOutcome,canTravelShip} from './galaxy-rules.js';
type Context={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string,privateToGm?:boolean,ownerId?:string|null)=>Promise<void>;fail:(status:number,message:string)=>never};
const query=(sql:string,args:unknown[]=[])=>pool.query(sql,args);
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
const json=<T>(v:unknown):T=>typeof v==='string'?JSON.parse(v):v as T;
const locRow=(r:any):GalaxyLocation=>({id:r.id,name:r.name,kind:r.kind,region:r.region,x:Number(r.x),y:Number(r.y),description:r.description,hidden:!!r.hidden,archived:!!r.archived,revision:Number(r.revision)});
const routeRow=(r:any):GalaxyRoute=>({id:r.id,name:r.name,originId:r.origin_id,destinationId:r.destination_id,hours:Number(r.hours),fuelCost:Number(r.fuel_cost),hidden:!!r.hidden,active:!!r.active,revision:Number(r.revision)});
const pageCursor=z.string().regex(/^[1-9]\d{0,19}$/).optional();
async function tx<T>(campaignId:string,work:(conn:PoolConnection)=>Promise<T>):Promise<T>{
 const conn=await pool.getConnection();try{
  await conn.beginTransaction();const c=await conn.query('SELECT id FROM campaigns WHERE id=? FOR UPDATE',[campaignId]);if(!c.length)throw new GalaxyError(404,'Campaign not found');
  const result=await work(conn);await conn.commit();return result;
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
async function world(c:Campaign):Promise<GalaxyData>{
 const gm=canManage(c.role);
 const locations=(await query('SELECT * FROM galaxy_locations WHERE campaign_id=? AND (?=TRUE OR (hidden=FALSE AND archived=FALSE)) ORDER BY name',[c.id,gm])).map(locRow);
 const byId=new Map<string,GalaxyLocation>(locations.map((l:GalaxyLocation)=>[l.id,l]));
 const routes=(await query('SELECT * FROM galaxy_routes WHERE campaign_id=? AND (?=TRUE OR (hidden=FALSE AND active=TRUE)) ORDER BY name',[c.id,gm])).map(routeRow).filter((r:GalaxyRoute)=>byId.has(r.originId)&&byId.has(r.destinationId)&&(gm||(!byId.get(r.originId)?.archived&&!byId.get(r.destinationId)?.archived)));
 return {locations,routes};
}
async function requireLocation(conn:PoolConnection,c:Campaign,id:string,allowArchive=false){
 const rows=await conn.query('SELECT * FROM galaxy_locations WHERE campaign_id=? AND id=? FOR UPDATE',[c.id,id]);
 if(!rows.length)throw new GalaxyError(404,'Location not found');
 const l=locRow(rows[0]);if(l.archived&&!allowArchive)throw new GalaxyError(400,'Location archived');return l;
}
async function validateShip(conn:PoolConnection,c:Campaign,b:ShipDraft,oldLocation?:string|null){
 if(b.locationId)await requireLocation(conn,c,b.locationId,b.locationId===oldLocation);
 const ids=[...new Set([b.ownerCharacterId,...b.crew.map(x=>x.characterId)].filter((x):x is string=>x!==null))];
 for(const id of ids){const chars=await conn.query('SELECT id FROM characters WHERE campaign_id=? AND id=? FOR UPDATE',[c.id,id]);if(!chars.length)throw new GalaxyError(400,'Character must belong to this campaign');}
}
async function crewWrite(conn:PoolConnection,shipId:string,crew:ShipDraft['crew']){
 await conn.query('DELETE FROM ship_crew WHERE ship_id=?',[shipId]);
 for(const member of crew)await conn.query('INSERT INTO ship_crew(ship_id,character_id,duty) VALUES (?,?,?)',[shipId,member.characterId,member.duty]);
}
async function shipEvent(conn:PoolConnection,c:Campaign,u:User,shipId:string,action:ShipEvent['action'],from:string|null,to:string|null,route?:GalaxyRoute){
 await conn.query('INSERT INTO ship_events(campaign_id,ship_id,actor_id,action,from_location,to_location,route_id,route_name,hours,fuel_cost) VALUES (?,?,?,?,?,?,?,?,?,?)',[c.id,shipId,u.id,action,from,to,route?.id??null,route?.name??null,route?.hours??null,route?.fuelCost??null]);
}
const shipJoin="SELECT s.*,ch.name AS owner_name,ch.owner_id AS owner_user,ch.status AS owner_status,l.name AS location_name,l.hidden AS location_hidden,l.archived AS location_archived,op.payload AS operations FROM ships s LEFT JOIN characters ch ON ch.id=s.owner_character_id LEFT JOIN galaxy_locations l ON l.id=s.location_id LEFT JOIN ship_operations op ON op.ship_id=s.id AND op.campaign_id=s.campaign_id";
const shipScope="( ?=TRUE OR s.owner_character_id IS NULL OR (?=TRUE AND (ch.owner_id=? OR EXISTS(SELECT 1 FROM ship_crew sc JOIN characters member ON member.id=sc.character_id WHERE sc.ship_id=s.id AND member.owner_id=?))))";
async function canSeeShip(c:Campaign,u:User,id:string){
 const rows=await query(shipJoin+' WHERE s.campaign_id=? AND s.id=? AND '+shipScope,[c.id,id,canManage(c.role),c.role==='player',u.id,u.id]);if(!rows.length)throw new GalaxyError(404,'Ship not found');return rows[0];
}
function toShip(r:any,crew:Ship['crew'],c:Campaign,u:User,crewPilot=false):Ship{
 const restricted=!!r.location_id&&!canManage(c.role)&&(!!r.location_hidden||!!r.location_archived);
 return {id:r.id,name:r.name,shipClass:r.ship_class,ownerCharacterId:r.owner_character_id,ownerName:r.owner_name,locationId:restricted?null:r.location_id,locationName:restricted?null:r.location_name,locationRestricted:restricted,status:r.status,stats:json(r.stats),notes:r.notes,upgrades:json(r.upgrades),crew,revision:Number(r.revision),canTravel:!restricted&&!!r.location_id&&(!r.operations||json<ShipOperations>(r.operations).battle?.status!=='active')&&(canTravelShip(c.role,u.id,r.owner_user,r.owner_status,r.status)||crewPilot)};
}
export function registerGalaxyRoutes(app:Express,ctx:Context){
 const path='/api/campaigns/:id';
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req);const c=await ctx.campaign(u,req.params.id);return {u,c};};
 const gmGuard=async(req:Request)=>{const v=await guard(req);if(!canManage(v.c.role))ctx.fail(403,'Insufficient permissions');return v;};
 app.get(path+'/galaxy',route(async(req,res)=>{const {c}=await guard(req);res.json(await world(c));}));
 app.post(path+'/galaxy/starter',route(async(req,res)=>{
  const {c}=await gmGuard(req),body=z.object({withRoutes:z.boolean().default(false)}).strict().parse(req.body??{});const count=await tx(c.id,async conn=>{
   const atlas=c.universeKind==='custom'?coreAtlas(c.location):{locations:starterLocations,routes:starterRoutes};
   let n=0,links=0;for(const l of atlas.locations){
    const r=await conn.query('INSERT IGNORE INTO galaxy_locations(id,campaign_id,name,kind,region,x,y,description,hidden,archived) VALUES (?,?,?,?,?,?,?,?,?,?)',[randomUUID(),c.id,l.name,l.kind,l.region,l.x,l.y,l.description,l.hidden,l.archived]);n+=Number(r.affectedRows);
   }
   if(body.withRoutes){
    const rows=await conn.query('SELECT id,name FROM galaxy_locations WHERE campaign_id=? AND hidden=FALSE AND archived=FALSE',[c.id]),ids=new Map<string,string>(rows.map((r:any)=>[r.name.toLowerCase(),r.id]));
    for(const r of atlas.routes){const a=ids.get(r.a.toLowerCase()),b=ids.get(r.b.toLowerCase());if(!a||!b)continue;const [origin,dest]=routeEndpoints(a,b);
     const result=await conn.query('INSERT IGNORE INTO galaxy_routes(id,campaign_id,origin_id,destination_id,name,hours,fuel_cost,hidden,active) VALUES (?,?,?,?,?,?,?,FALSE,TRUE)',[randomUUID(),c.id,origin,dest,r.a+' – '+r.b,r.hours,r.fuelCost]);links+=Number(result.affectedRows);
    }
   }return {created:n,routesCreated:links};
  });await ctx.notify(c.id);res.json(count);
 }));
 app.post(path+'/galaxy/locations',route(async(req,res)=>{
  const {c}=await gmGuard(req),b=locationSchema.parse(req.body),id=randomUUID();
  await tx(c.id,async conn=>{await conn.query('INSERT INTO galaxy_locations(id,campaign_id,name,kind,region,x,y,description,hidden,archived) VALUES (?,?,?,?,?,?,?,?,?,?)',[id,c.id,b.name,b.kind,b.region,b.x,b.y,b.description,b.hidden,b.archived]);});
  await ctx.notify(c.id,b.hidden);res.status(201).json({id,revision:1,...b});
 }));
 app.patch(path+'/galaxy/locations/:locationId',route(async(req,res)=>{
  const {c}=await gmGuard(req),{location:b,revision}=z.object({location:locationSchema,revision:revisionSchema}).strict().parse(req.body);
  const old=await tx(c.id,async conn=>{const before=await requireLocation(conn,c,req.params.locationId,true);if(before.revision!==revision)throw new GalaxyError(409,'Location changed; reopen before saving');await conn.query('UPDATE galaxy_locations SET name=?,kind=?,region=?,x=?,y=?,description=?,hidden=?,archived=?,revision=revision+1 WHERE campaign_id=? AND id=?',[b.name,b.kind,b.region,b.x,b.y,b.description,b.hidden,b.archived,c.id,before.id]);return before;});
  await ctx.notify(c.id,old.hidden&&b.hidden);res.json({id:old.id,revision:old.revision+1,...b});
 }));
 app.post(path+'/galaxy/routes',route(async(req,res)=>{
  const {c}=await gmGuard(req),b=routeSchema.parse(req.body),id=randomUUID(),[originId,destinationId]=routeEndpoints(b.originId,b.destinationId);
  await tx(c.id,async conn=>{await requireLocation(conn,c,originId);await requireLocation(conn,c,destinationId);await conn.query('INSERT INTO galaxy_routes(id,campaign_id,origin_id,destination_id,name,hours,fuel_cost,hidden,active) VALUES (?,?,?,?,?,?,?,?,?)',[id,c.id,originId,destinationId,b.name,b.hours,b.fuelCost,b.hidden,b.active]);});
  await ctx.notify(c.id,b.hidden);res.status(201).json({id,revision:1,...b,originId,destinationId});
 }));
 app.patch(path+'/galaxy/routes/:routeId',route(async(req,res)=>{
  const {c}=await gmGuard(req),{route:b,revision}=z.object({route:routeSchema,revision:revisionSchema}).strict().parse(req.body),[originId,destinationId]=routeEndpoints(b.originId,b.destinationId);
  const old=await tx(c.id,async conn=>{
   const rows=await conn.query('SELECT * FROM galaxy_routes WHERE campaign_id=? AND id=? FOR UPDATE',[c.id,req.params.routeId]);if(!rows.length)throw new GalaxyError(404,'Route not found');const before=routeRow(rows[0]);
   if(before.revision!==revision)throw new GalaxyError(409,'Route changed; reopen before saving');
   await requireLocation(conn,c,originId,!b.active);await requireLocation(conn,c,destinationId,!b.active);
   await conn.query('UPDATE galaxy_routes SET origin_id=?,destination_id=?,name=?,hours=?,fuel_cost=?,hidden=?,active=?,revision=revision+1 WHERE campaign_id=? AND id=?',[originId,destinationId,b.name,b.hours,b.fuelCost,b.hidden,b.active,c.id,before.id]);return before;
  });await ctx.notify(c.id,old.hidden&&b.hidden);res.json({id:old.id,revision:old.revision+1,...b,originId,destinationId});
 }));
 app.get(path+'/ships',route(async(req,res)=>{
  const {u,c}=await guard(req),gm=canManage(c.role),g=await world(c);
  const rows=await query(shipJoin+' WHERE s.campaign_id=? AND '+shipScope+' ORDER BY s.name',[c.id,gm,c.role==='player',u.id,u.id]);
  const allCrew=await query('SELECT sc.ship_id,sc.character_id,sc.duty,ch.name,ch.owner_id,ch.status,ch.sheet FROM ship_crew sc JOIN ships s ON s.id=sc.ship_id JOIN characters ch ON ch.id=sc.character_id WHERE s.campaign_id=? ORDER BY ch.name',[c.id]);
  const crewMap=new Map<string,Ship['crew']>();for(const m of allCrew){const a=crewMap.get(m.ship_id)??[];a.push({characterId:m.character_id,duty:m.duty,name:m.name});crewMap.set(m.ship_id,a);}
  const characters=gm?await query('SELECT id,name,status FROM characters WHERE campaign_id=? ORDER BY name',[c.id]):[];
  const auto=c.role==='player'&&(await planState(pool,c.id)).automatic;
  const pilotMap=new Map<string,{id:string;owner_id:string|null;status:string;sheet:Sheet}[]>();
  if(auto)for(const m of allCrew){const a=pilotMap.get(m.ship_id)??[];a.push({id:m.character_id,owner_id:m.owner_id,status:m.status,sheet:json<Sheet>(m.sheet)});pilotMap.set(m.ship_id,a);}
  res.json({...g,ships:rows.map((r:any)=>toShip(r,crewMap.get(r.id)??[],c,u,auto&&['docked','active'].includes(r.status)&&canBridgePilot(r.operations?json<ShipOperations>(r.operations):newOperations(),u.id,pilotMap.get(r.id)??[]))),characters});
 }));
 app.post(path+'/ships',route(async(req,res)=>{
  const {u,c}=await gmGuard(req),b=shipSchema.parse(req.body),id=randomUUID();
  await tx(c.id,async conn=>{await validateShip(conn,c,b);await conn.query('INSERT INTO ships(id,campaign_id,owner_character_id,location_id,name,ship_class,status,stats,notes,upgrades) VALUES (?,?,?,?,?,?,?,?,?,?)',[id,c.id,b.ownerCharacterId,b.locationId,b.name,b.shipClass,b.status,JSON.stringify(b.stats),b.notes,JSON.stringify(b.upgrades)]);await crewWrite(conn,id,b.crew);await shipEvent(conn,c,u,id,'created',null,b.locationId);});
  // Send only generic invalidation; data restrictions are independently applied by GET.
  await ctx.notify(c.id);res.status(201).json({id});
 }));
 app.patch(path+'/ships/:shipId',route(async(req,res)=>{
  const {u,c}=await gmGuard(req),{ship:b,revision}=z.object({ship:shipSchema,revision:revisionSchema}).strict().parse(req.body);
  await tx(c.id,async conn=>{
   const rows=await conn.query('SELECT * FROM ships WHERE id=? AND campaign_id=? FOR UPDATE',[req.params.shipId,c.id]);if(!rows.length)throw new GalaxyError(404,'Ship not found');const prev=rows[0];
   await ensureNoSpaceBattle(conn,c.id,prev.id);
   if(Number(prev.revision)!==revision)throw new GalaxyError(409,'Ship changed; reopen before saving');
   await validateShip(conn,c,b,prev.location_id);
   await conn.query('UPDATE ships SET owner_character_id=?,location_id=?,name=?,ship_class=?,status=?,stats=?,notes=?,upgrades=?,revision=revision+1 WHERE campaign_id=? AND id=?',[b.ownerCharacterId,b.locationId,b.name,b.shipClass,b.status,JSON.stringify(b.stats),b.notes,JSON.stringify(b.upgrades),c.id,prev.id]);
   await crewWrite(conn,prev.id,b.crew);await shipEvent(conn,c,u,prev.id,'updated',prev.location_id,b.locationId);
  });await ctx.notify(c.id);res.json({ok:true});
 }));
 app.post(path+'/ships/:shipId/travel',route(async(req,res)=>{
  const {u,c}=await guard(req);if(!canPlay(c.role))ctx.fail(403,'Insufficient permissions');
  const b=z.object({routeId:z.string().uuid(),revision:revisionSchema,party:z.boolean().default(false)}).strict().parse(req.body);
  const result=await tx(c.id,async conn=>{
   const rows=await conn.query('SELECT * FROM ships WHERE campaign_id=? AND id=? FOR UPDATE',[c.id,req.params.shipId]);if(!rows.length)throw new GalaxyError(404,'Ship not found');
   const ship=rows[0],stats=json<ShipDraft['stats']>(ship.stats);
   await ensureNoSpaceBattle(conn,c.id,ship.id);
   const owner=ship.owner_character_id?(await conn.query('SELECT owner_id,status FROM characters WHERE campaign_id=? AND id=? FOR UPDATE',[c.id,ship.owner_character_id]))[0]:null;
   if(!canTravelShip(c.role,u.id,owner?.owner_id??null,owner?.status??null,ship.status)){
    const p=await planState(conn,c.id);
    if(c.role!=='player'||!p.automatic||!p.members.some(m=>m.user_id===u.id&&(m.role==='player'||m.player_mode))||!['docked','active'].includes(ship.status))throw new GalaxyError(403,'Ship cannot travel');
    const crew=await conn.query('SELECT ch.id,ch.owner_id,ch.status,ch.sheet FROM ship_crew sc JOIN characters ch ON ch.id=sc.character_id WHERE sc.ship_id=? AND ch.campaign_id=? AND ch.owner_id=?',[ship.id,c.id,u.id]);
    if(!canBridgePilot(await readOperations(conn,c.id,ship.id),u.id,crew.map((m:any)=>({...m,sheet:json<Sheet>(m.sheet)}))))throw new GalaxyError(403,'An active crew pilot on the bridge is required');
   }
   if(Number(ship.revision)!==b.revision)throw new GalaxyError(409,'Ship changed; reopen before saving');
   const routes=await conn.query('SELECT * FROM galaxy_routes WHERE campaign_id=? AND id=? FOR UPDATE',[c.id,b.routeId]);if(!routes.length)throw new GalaxyError(404,'Route not found');const r=routeRow(routes[0]);
   const origin=await requireLocation(conn,c,r.originId),destination=await requireLocation(conn,c,r.destinationId);
   if(!canManage(c.role)&&(r.hidden||origin.hidden||destination.hidden))throw new GalaxyError(404,'Route not found');
   const moved=travelOutcome(ship.location_id,r,stats.fuel);
   await conn.query("UPDATE ships SET location_id=?,status='docked',stats=?,revision=revision+1 WHERE campaign_id=? AND id=?",[moved.destination,JSON.stringify({...stats,fuel:moved.fuel}),c.id,ship.id]);
   await shipEvent(conn,c,u,ship.id,'travel',ship.location_id,moved.destination,r);
   if(!origin.hidden&&!destination.hidden)await recordTravelEvent(conn,c.id,ship.id);
   if(b.party){
    if(!canManage(c.role)&&!(await planState(conn,c.id)).automatic)throw new GalaxyError(403,'Only a GM or automatic campaign may move the party');
    const [party]=await conn.query('SELECT location FROM campaigns WHERE id=?',[c.id]),from=ship.location_id===origin.id?origin:destination,to=moved.destination===origin.id?origin:destination;
    if(from.hidden||to.hidden||normalize(party.location)!==normalize(from.name))throw new GalaxyError(409,'Party must be at the public departure location');
    await conn.query('UPDATE campaigns SET location=? WHERE id=?',[to.name,c.id]);
    const events=['A relay reports clear navigation.','A civilian courier requests news from the crew.','A sensor anomaly invites further investigation.','A passing merchant shares local trade rumors.'];
    await conn.query('INSERT INTO campaign_events(id,campaign_id,actor_id,message) VALUES (?,?,?,?)',[randomUUID(),c.id,u.id,('Party journey: '+from.name+' → '+to.name+' · '+r.hours+'h · '+events[randomInt(events.length)]).slice(0,500)]);
   }
   return moved;
  });await ctx.notify(c.id);res.json(result);
 }));
 app.get(path+'/ships/:shipId/history',route(async(req,res)=>{
  const {u,c}=await guard(req);await canSeeShip(c,u,req.params.shipId);
  const before=pageCursor.parse(req.query.before),gm=canManage(c.role);
  const rows=await query("SELECT CAST(e.id AS CHAR) AS id,e.action,e.route_name,e.hours,e.fuel_cost,e.created_at,u.name AS actor,a.name AS from_name,b.name AS to_name FROM ship_events e JOIN users u ON e.actor_id=u.id LEFT JOIN galaxy_locations a ON a.id=e.from_location LEFT JOIN galaxy_locations b ON b.id=e.to_location LEFT JOIN galaxy_routes r ON r.id=e.route_id WHERE e.campaign_id=? AND e.ship_id=? AND (?=TRUE OR (COALESCE(a.hidden,FALSE)=FALSE AND COALESCE(a.archived,FALSE)=FALSE AND COALESCE(b.hidden,FALSE)=FALSE AND COALESCE(b.archived,FALSE)=FALSE AND COALESCE(r.hidden,FALSE)=FALSE)) AND (? IS NULL OR e.id<CAST(? AS UNSIGNED)) ORDER BY e.id DESC LIMIT 51",[c.id,req.params.shipId,gm,before??null,before??null]);
  const events:ShipEvent[]=rows.slice(0,50).map((r:any)=>({id:String(r.id),action:r.action,actor:r.actor,fromName:r.from_name,toName:r.to_name,routeName:r.route_name,hours:r.hours===null?null:Number(r.hours),fuelCost:r.fuel_cost===null?null:Number(r.fuel_cost),createdAt:r.created_at}));
  res.json({events,nextBefore:rows.length>50?events[49].id:null});
 }));
}
