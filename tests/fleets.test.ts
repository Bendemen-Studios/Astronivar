import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createFleet,fleetAction,canManageFleet,distinctCrew,fleetLocation,readyFleet,moveFleet,fleetMission,serviceFleet,type OperationalShip} from '../src/server/fleet-rules.js';
import {newSheet} from '../src/shared/model.js';
const stats={hull:8,maxHull:10,shield:2,maxShield:2,fuel:5,maxFuel:6,cargoCapacity:20,crewCapacity:4,hyperdrive:'standard'};
const ship=(id:string,crewIds:string[],patch:Partial<OperationalShip>={}):OperationalShip=>({id,crewIds,stats:{...stats},locationId:'a',visible:true,status:'docked',battle:false,...patch});
test('fleet schema bounds unique ships, revisions and physical dice',()=>{
 const id=randomUUID(),commanderId=randomUUID(),data={name:' Fleet ',commanderId,funding:'commander',shipIds:[id]};
 assert.equal(createFleet.parse(data).name,'Fleet');
 assert.equal(createFleet.safeParse({...data,shipIds:[id,id.toUpperCase()]}).success,false);
 assert.equal(createFleet.safeParse({...data,shipIds:Array.from({length:13},()=>randomUUID())}).success,false);
 assert.equal(fleetAction.safeParse({action:'mission',kind:'patrol',revision:1,manualDie:21}).success,false);
 assert.equal(fleetAction.safeParse({action:'archive',revision:0}).success,false);
});
test('management respects automatic mode, ownership, funding and pause',()=>{
 assert.equal(canManageFleet(true,false,false,false,false,false,'treasury'),true);
 assert.equal(canManageFleet(true,false,false,true,false,false,'treasury'),false);
 assert.equal(canManageFleet(false,true,true,false,true,true,'commander'),true);
 for(const args of [[false,true,false,false,true,true,'commander'],[false,true,true,false,true,false,'commander'],[false,true,true,false,true,true,'treasury']] as const)assert.equal(canManageFleet(...args),false);
});
test('distinct crew matching handles overlap and cannot double-count',()=>{
 const a=ship('1',['captain','pilot']),b=ship('2',['captain']);
 assert.equal(distinctCrew([a,b]),true);
 assert.equal(distinctCrew([ship('1',['captain']),b]),false);
 assert.throws(()=>readyFleet([a,b],'absent'),/commander/);
});
test('readiness rejects split, invisible, broken, battle and missing ships',()=>{
 const a=ship('1',['captain']);
 for(const patch of [{locationId:'b'},{visible:false},{battle:true},{status:'destroyed'},{stats:{...stats,hull:0}}] as Partial<OperationalShip>[])assert.throws(()=>readyFleet([a,ship('2',['pilot'],patch)],'captain'));
 assert.equal(fleetLocation([]),null);assert.throws(()=>readyFleet([],'captain'));
});
test('travel reduces every ship independently; insufficient fuel yields no changes',()=>{
 const a=ship('1',['captain']),b=ship('2',['pilot']),r={originId:'a',destinationId:'b',active:true,fuelCost:3};
 assert.deepEqual(moveFleet([a,b],'captain',r),[{id:'1',destination:'b',fuel:2},{id:'2',destination:'b',fuel:2}]);
 b.stats.fuel=0;assert.throws(()=>moveFleet([a,b],'captain',r),/fuel/);assert.equal(a.stats.fuel,5);
});
test('missions spend fuel on failure too, use leadership and scale rewards',()=>{
 const a=ship('1',['captain']),b=ship('2',['pilot']),sheet={...newSheet(),skills:[{name:'Leadership',value:2}]};
 const success=fleetMission([a,b],'captain',sheet,'patrol',10);
 assert.equal(success.reward,80);assert.equal(success.result.total,12);assert.equal(success.ships[0].stats.fuel,4);
 const fail=fleetMission([a,b],'captain',sheet,'escort',1);
 assert.equal(fail.reward,0);assert.equal(fail.ships[1].stats.fuel,4);assert.equal(a.stats.fuel,5);
});
test('service caps hull and fuel and charges per vessel',()=>{
 const a=ship('1',['captain'],{status:'damaged'}),b=ship('2',['pilot'],{stats:{...stats,hull:10,fuel:6}});
 const r=serviceFleet([a,b],'captain');assert.equal(r.cost,50);assert.equal(r.ships[0].stats.hull,9);assert.equal(r.ships[0].stats.fuel,6);assert.equal(r.ships[1].stats.hull,10);
});
