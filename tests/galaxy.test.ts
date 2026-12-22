import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findGalaxyPath} from '../src/shared/navigation.js';
import {locationSchema,routeSchema,shipSchema,routeEndpoints,travelOutcome,canTravelShip,GalaxyError,starterLocations,starterRoutes} from '../src/server/galaxy-rules.js';
import {defaultShipStats,type GalaxyLocation,type GalaxyRoute,type ShipDraft} from '../src/shared/model.js';
const a='a6648439-27c9-4134-a656-88c84ae3279b',b='b6648439-27c9-4134-a656-88c84ae3279b',c='c6648439-27c9-4134-a656-88c84ae3279b';
const loc=(id:string,archived=false):GalaxyLocation=>({id,name:id,kind:'planet',region:'',x:300,y:200,description:'',hidden:false,archived,revision:1});
const line=(id:string,originId:string,destinationId:string,hours:number,fuelCost:number,active=true):GalaxyRoute=>({id,name:id,originId,destinationId,hours,fuelCost,active,hidden:false,revision:1});
test('location and schematic starter map schema',()=>{
 assert.equal(starterLocations.length,60);assert.equal(new Set(starterLocations.map(l=>l.name)).size,60);
 for(const l of starterLocations)assert.ok(locationSchema.safeParse(l).success);
 const names=new Set(starterLocations.map(l=>l.name));assert.equal(starterRoutes.length,74);assert.ok(starterRoutes.every(r=>names.has(r.a)&&names.has(r.b)&&r.a!==r.b&&r.hours>0&&r.fuelCost>=0));
 assert.ok(!locationSchema.safeParse({...starterLocations[0],x:1001}).success);
});
test('routes normalize endpoints and forbid self-connections',()=>{
 assert.deepEqual(routeEndpoints(b,a.toUpperCase()),[a,b]);assert.throws(()=>routeEndpoints(a,a.toUpperCase()),GalaxyError);
 assert.ok(!routeSchema.safeParse({name:'route',originId:a,destinationId:a,hours:1,fuelCost:3,hidden:false,active:true}).success);
 assert.ok(!routeSchema.safeParse({name:'route',originId:a,destinationId:b,hours:0,fuelCost:3,hidden:false,active:true}).success);
});
test('planner finds fastest or lowest fuel path and handles backwards travel',()=>{
 const locations=[loc(a),loc(b),loc(c)],routes=[line('ab',a,b,2,7),line('bc',b,c,2,7),line('ac',a,c,8,2)];
 const fast=findGalaxyPath(locations,routes,c,a,'hours')!;assert.equal(fast.hours,4);assert.equal(fast.fuel,14);assert.deepEqual(fast.legs.map(l=>l.toId),[b,a]);
 const efficient=findGalaxyPath(locations,routes,a,c,'fuel')!;assert.equal(efficient.fuel,2);assert.equal(efficient.hours,8);
});
test('planner ignores archived locations and disabled routes',()=>{
 assert.equal(findGalaxyPath([loc(a),loc(b,true),loc(c)],[line('ab',a,b,1,1),line('bc',b,c,1,1),line('ac',a,c,1,1,false)],a,c),null);
 assert.equal(findGalaxyPath([loc(a),loc(b)],[line('ab',a,b,1,0)],a,b,'fuel')?.fuel,0);
});
test('travel validates route continuity, active status, fuel and reverse travel',()=>{
 const r=line('ab',a,b,5,3);
 assert.deepEqual(travelOutcome(a,r,5),{destination:b,fuel:2});
 assert.deepEqual(travelOutcome(b,r,3),{destination:a,fuel:0});
 assert.throws(()=>travelOutcome(c,r,5),GalaxyError);
 assert.throws(()=>travelOutcome(a,r,2),GalaxyError);
 assert.throws(()=>travelOutcome(a,{...r,active:false},5),GalaxyError);
});
test('ship stats and crew are bounded and nonduplicate',()=>{
 const s:ShipDraft={name:'Explorer',shipClass:'',ownerCharacterId:null,locationId:null,status:'docked',stats:defaultShipStats(),notes:'',upgrades:[],crew:[{characterId:a,duty:'Pilot'}]};
 assert.ok(shipSchema.safeParse(s).success);
 assert.ok(!shipSchema.safeParse({...s,stats:{...s.stats,fuel:s.stats.maxFuel+1}}).success);
 assert.ok(!shipSchema.safeParse({...s,crew:[...s.crew,...s.crew]}).success);
 assert.ok(!shipSchema.safeParse({...s,stats:{...s.stats,crewCapacity:0}}).success);
});
test('travel permissions require eligible status and active owner for players',()=>{
 assert.ok(canTravelShip('player','owner','owner','active','docked'));
 assert.ok(!canTravelShip('player','other','owner','active','active'));
 assert.ok(!canTravelShip('player','owner','owner','retired','active'));
 assert.ok(!canTravelShip('player','owner',null,null,'docked'));
 assert.ok(!canTravelShip('spectator','owner','owner','active','docked'));
 assert.ok(canTravelShip('gm','gm',null,null,'active'));
 assert.ok(!canTravelShip('gm','gm',null,null,'destroyed'));
});
