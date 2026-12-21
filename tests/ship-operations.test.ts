import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newSheet,defaultShipStats} from '../src/shared/model.js';
import {initialProgression} from '../src/shared/progression.js';
import {newOperations,moveCrew,requireStation,check,addParts,install,repair,startBattle,battleAction,enemyRound,discovery,expeditionAvailable,contributeExpedition,crewCanControl,canBridgePilot,DAY} from '../src/server/ship-operations-rules.js';
import type {Expedition} from '../src/shared/ship-operations.js';
test('crew moves along station graph, cannot teleport or use wrong station',()=>{
 const s=newOperations();assert.throws(()=>moveCrew(s,'crew','Sensors'));moveCrew(s,'crew','Bridge');requireStation(s,'crew','Bridge');assert.throws(()=>requireStation(s,'crew','Engineering'));moveCrew(s,'crew','Sensors');moveCrew(s,'crew','Engineering');assert.equal(s.positions.crew,'Engineering');assert.equal(s.positions.other,undefined);
 assert.ok(crewCanControl('owner',false,{owner_id:'owner',status:'active'}));assert.ok(!crewCanControl('owner',false,{owner_id:'other',status:'active'}));assert.ok(!crewCanControl('gm',true,{owner_id:'other',status:'active'}));assert.ok(crewCanControl('gm',true,{owner_id:null,status:'active'}));assert.ok(!crewCanControl('owner',false,{owner_id:'owner',status:'retired'}));
});
test('d20 skill checks use progression or capped legacy modifier, server-generated values',()=>{
 const sheet={...newSheet(),progression:initialProgression('Engineer','Engineering')};
 assert.deepEqual(check(sheet,'Engineering',12,0,()=>8),{die:8,bonus:4,total:12,dc:12,passed:true});
 assert.equal(check({...newSheet(),skills:[{name:'Piloting',value:100}]},'Piloting',15,0,()=>5).total,15);
});
test('salvage and functional upgrades are bounded and non-repeatable; repair preserves max hull',()=>{
 const s=newOperations(),stats={...defaultShipStats(),hull:1};assert.throws(()=>repair(s,stats));addParts(s,5);install(s,'Repair drone');assert.equal(s.parts,2);assert.throws(()=>install(s,'Repair drone'));repair(s,stats);assert.equal(stats.hull,5);assert.equal(s.parts,1);repair(s,stats);assert.equal(stats.hull,9);assert.equal(s.parts,0);assert.throws(()=>repair(s,stats));addParts(s,9999);assert.equal(s.parts,1000);
});
test('space combat tracks station actions, applies actual shields/hull, and awards victory once',()=>{
 const s=newOperations(),stats={...defaultShipStats(),maxHull:20,hull:20,shield:2,maxShield:2};
 startBattle(s,stats);assert.throws(()=>startBattle(s,stats));assert.throws(()=>enemyRound(s,stats));const sheet=newSheet();
 battleAction(s,stats,'evade',sheet,()=>20);assert.throws(()=>battleAction(s,stats,'retreat',sheet,()=>20));
 enemyRound(s,stats,(min,max)=>max===21?20:4);assert.equal(stats.shield,0);assert.equal(stats.hull,14);assert.equal(s.battle!.round,2);assert.equal(s.battle!.used.length,0);
 battleAction(s,stats,'restore',sheet,()=>20);assert.equal(stats.shield,1);
 battleAction(s,stats,'fire',sheet,(min,max)=>max===21?20:4);assert.equal(s.battle!.hull,1);
 enemyRound(s,stats,()=>1);battleAction(s,stats,'fire',sheet,(min,max)=>max===21?20:1);assert.equal(s.battle!.status,'victory');assert.equal(s.parts,3);assert.throws(()=>battleAction(s,stats,'fire',sheet));assert.equal(s.parts,3);
});
test('defeat disables hull but never destroys characters; retreat ends encounter',()=>{
 const s=newOperations(),stats={...defaultShipStats(),hull:1,shield:0};
 startBattle(s,stats);battleAction(s,stats,'fire',newSheet(),()=>1);enemyRound(s,stats,(min,max)=>max===21?20:4);assert.equal(stats.hull,0);assert.equal(s.battle!.status,'defeat');
 stats.hull=2;startBattle(s,stats);battleAction(s,stats,'retreat',newSheet(),()=>20);assert.equal(s.battle!.status,'retreated');
});
test('survey generates deterministic original planet per ship/day inside atlas bounds',()=>{
 const at=DAY*10,d=discovery('ship',at,{x:0,y:1000});assert.deepEqual(d,discovery('ship',at+100,{x:0,y:1000}));assert.notEqual(d.name,discovery('ship',at+DAY,{x:0,y:1000}).name);assert.ok(d.x>=0&&d.x<=1000&&d.y>=0&&d.y<=1000);
});
test('shared expedition requires same continuity, era, date, location and scheduled time',()=>{
 const a={continuity:'Prime',era:'Network',date:'342',location:'Station'};
 assert.ok(expeditionAvailable(a,{...a,location:' station '},a,100,100));assert.ok(!expeditionAvailable(a,{...a,date:'343'},null,null,100));assert.ok(!expeditionAvailable(a,{...a,location:'Elsewhere'},null,null,100));assert.ok(!expeditionAvailable(a,a,{...a,era:'Old'},null,100));assert.ok(!expeditionAvailable(a,a,a,101,100));
});
test('two distinct campaign contributions produce one shared outcome and cannot be replayed',()=>{
 const e:Expedition={id:'exp',title:'Survey',location:'Station',continuity:'Prime',era:'Network',date:'342',started:0,finished:null,contributions:{},outcome:null};
 const c={alias:'one',task:'survey',check:check(newSheet(),'Perception',12,0,()=>20)};
 contributeExpedition(e,'a',c,10);assert.equal(e.finished,null);assert.throws(()=>contributeExpedition(e,'a',c,11));
 contributeExpedition(e,'b',{...c,alias:'two'},12);assert.equal(e.finished,12);assert.match(e.outcome!,/Both crews/);assert.throws(()=>contributeExpedition(e,'b',c,13));
});
test('migration adds only separate tables, preserving ships and multiplayer data',async()=>{
 const {readFile}=await import('node:fs/promises');const sql=await readFile(new URL('../migrations/017_ship_exploration.sql',import.meta.url),'utf8');
 assert.match(sql,/CREATE TABLE IF NOT EXISTS ship_operations/);assert.match(sql,/CREATE TABLE IF NOT EXISTS shared_expeditions/);assert.doesNotMatch(sql,/\b(DROP|DELETE FROM|TRUNCATE|ALTER TABLE|GENERATED ALWAYS)\b/i);
});

test('shared automatic ship pilot must own an active crew member on the bridge',()=>{
 const s=newOperations(),crew=[{id:'pilot',owner_id:'user',status:'active',sheet:newSheet()}];
 assert.equal(canBridgePilot(s,'user',crew),false);moveCrew(s,'pilot','Bridge');assert.equal(canBridgePilot(s,'user',crew),true);assert.equal(canBridgePilot(s,'other',crew),false);
 assert.equal(canBridgePilot(s,'user',[{...crew[0],sheet:{...newSheet(),health:0}}]),false);startBattle(s,defaultShipStats());assert.equal(canBridgePilot(s,'user',crew),false);
});
