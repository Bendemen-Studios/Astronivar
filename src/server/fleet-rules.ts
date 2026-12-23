import {z} from 'zod';
import {randomInt} from 'node:crypto';
import type {Sheet,ShipStats,ShipStatus} from '../shared/model.js';
import {FLEET_LIMIT,FLEET_SERVICE_COST,fleetMissionKinds,fleetMissions,type FleetMissionKind} from '../shared/fleets.js';
import {GalaxyError,travelOutcome} from './galaxy-rules.js';
import {check} from './ship-operations-rules.js';
const uuid=z.string().uuid(),ids=z.array(uuid).min(1).max(FLEET_LIMIT).refine(a=>new Set(a.map(x=>x.toLowerCase())).size===a.length,'Duplicate ship');
const revision=z.number().int().min(1).max(2147483647);
export const createFleet=z.object({name:z.string().trim().min(1).max(120),commanderId:uuid,funding:z.enum(['treasury','commander']),shipIds:ids}).strict();
export const fleetAction=z.discriminatedUnion('action',[
 z.object({action:z.literal('roster'),revision,commanderId:uuid,shipIds:ids}).strict(),
 z.object({action:z.literal('travel'),revision,routeId:uuid}).strict(),
 z.object({action:z.literal('mission'),revision,kind:z.enum(fleetMissionKinds),manualDie:z.number().int().min(1).max(20).optional()}).strict(),
 z.object({action:z.literal('service'),revision}).strict(),
 z.object({action:z.literal('archive'),revision}).strict()
]);
export function requireFleet(ok:unknown,message:string,status=409):asserts ok{if(!ok)throw new GalaxyError(status,message);}
export function canManageFleet(gm:boolean,player:boolean,automatic:boolean,paused:boolean,ownsCommander:boolean,ownsShips:boolean,funding:string){return !paused&&(gm||(player&&automatic&&ownsCommander&&ownsShips&&funding==='commander'));}
export type OperationalShip={id:string;locationId:string|null;visible:boolean;status:ShipStatus;stats:ShipStats;crewIds:string[];battle:boolean};
export function fleetLocation(ships:Pick<OperationalShip,'locationId'|'visible'>[]){
 const site=ships[0]?.locationId;return site&&ships.every(s=>s.visible&&s.locationId===site)?site:null;
}
// One active character cannot operate two ships simultaneously. A small bipartite matching
// finds a valid distinct crew assignment even when characters appear on multiple rosters.
export function distinctCrew(ships:OperationalShip[]){
 const assigned=new Map<string,string>();
 function match(ship:OperationalShip,seen:Set<string>):boolean{
  for(const id of ship.crewIds){if(seen.has(id))continue;seen.add(id);const previous=assigned.get(id);if(!previous||match(ships.find(s=>s.id===previous)!,seen)){assigned.set(id,ship.id);return true;}}
  return false;
 }
 return ships.every(s=>match(s,new Set()));
}
export function readyFleet(ships:OperationalShip[],commanderId:string,service=false){
 const site=fleetLocation(ships);requireFleet(site,'Fleet ships must be at the same visible location');
 requireFleet(ships.every(s=>!s.battle),'Finish active space battles first');
 requireFleet(ships.every(s=>s.stats.hull>0&&(service?['docked','active','damaged']:['docked','active']).includes(s.status)),'A fleet ship is not operational');
 requireFleet(ships.some(s=>s.crewIds.includes(commanderId))&&distinctCrew(ships),'Each ship needs a distinct active crew member; commander must be aboard');
 return site;
}
export function moveFleet(ships:OperationalShip[],commander:string,route:{originId:string;destinationId:string;active:boolean;fuelCost:number}){
 const site=readyFleet(ships,commander);const moves=ships.map(s=>({id:s.id,...travelOutcome(site,route,s.stats.fuel)}));return moves;
}
export function fleetMission(ships:OperationalShip[],commander:string,sheet:Sheet,kind:FleetMissionKind,manualDie?:number,random=randomInt){
 readyFleet(ships,commander);requireFleet(ships.every(s=>s.stats.fuel>=1),'Every ship needs at least one fuel');
 const rule=fleetMissions[kind],result=check(sheet,'Leadership',rule.dc,0,manualDie===undefined?random:()=>manualDie);
 return {result,reward:result.passed?rule.reward*ships.length:0,ships:ships.map(s=>({id:s.id,stats:{...s.stats,fuel:s.stats.fuel-1}}))};
}
export function serviceFleet(ships:OperationalShip[],commander:string){
 readyFleet(ships,commander,true);return {cost:FLEET_SERVICE_COST*ships.length,ships:ships.map(s=>({id:s.id,stats:{...s.stats,hull:Math.min(s.stats.maxHull,s.stats.hull+1),fuel:Math.min(s.stats.maxFuel,s.stats.fuel+2)}}))};
}
