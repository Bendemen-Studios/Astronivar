import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {generateWorld,projectWorld,revealAround,canTraverse,siteQuest,worldAction,aiWorldSchema,siteActivity,sharedPositionAllowed} from '../src/server/world-rules.js';
import {cellIndex,distance} from '../src/shared/world.js';
import {attackResult,advanceTurn,battleAction,storySchema} from '../src/server/story-rules.js';
import {newToken,type BattleState} from '../src/shared/story.js';
import {automaticAllowed} from '../src/server/plan-rules.js';
import {starterLocations} from '../src/server/galaxy-rules.js';
test('every starter world is deterministic, all sites linked by passable cells',()=>{
 for(const loc of starterLocations){const w=generateWorld(loc.name,loc.kind);assert.deepEqual(w,generateWorld(loc.name,loc.kind));assert.equal(w.terrain.length,96);assert.equal(w.sites.length,7);
 const q=[w.sites[0]],seen=new Set([cellIndex(q[0],w.width)]);for(let i=0;i<q.length;i++){const c=q[i];for(const d of [{x:c.x+1,y:c.y},{x:c.x-1,y:c.y},{x:c.x,y:c.y+1},{x:c.x,y:c.y-1}])if(canTraverse(w,c,d)&&!seen.has(cellIndex(d,w.width))){seen.add(cellIndex(d,w.width));q.push({...q[0],...d});}}
 assert.ok(w.sites.every(s=>seen.has(cellIndex(s,w.width))));}
});
test('fog is server-projected, GM can inspect; only owned tokens controllable',()=>{
 const w=generateWorld('Veyra Station','station');w.tokens=[{characterId:'own',name:'A',x:1,y:4},{characterId:'other',name:'B',x:1,y:4},{characterId:'secret',name:'C',x:9,y:4}];const player=projectWorld(w,false,new Set(['own']));
 assert.equal(player.terrain.filter(Boolean).length,5);assert.equal(player.sites.length,1);assert.equal(player.tokens.length,2);assert.equal(player.tokens[0].canControl,true);assert.equal(player.tokens[1].canControl,false);assert.equal(projectWorld(w,true,new Set()).sites.length,7);
 revealAround(w,{x:9,y:4});assert.equal(projectWorld(w,false,new Set()).tokens.length,3);assert.ok(!canTraverse(w,{x:1,y:4},{x:9,y:4}));
});
test('local quests valid, generated data cannot inject credits or mechanics',()=>{
 const w=generateWorld('Nexara','planet');assert.ok(storySchema.safeParse(siteQuest(w.sites[1],'Nexara')).success);
 assert.equal(worldAction.safeParse({action:'move',revision:1,characterId:'invalid',to:{x:1,y:1}}).success,false);
 const sites=w.sites.map(({id,name,description,npc})=>({id,name,description,npc}));assert.ok(aiWorldSchema.safeParse({sites}).success);assert.ok(!aiWorldSchema.safeParse({sites:sites.map(s=>({...s,reward:999999}))}).success);assert.ok(siteActivity(w.sites[0],'2026-12-21').includes(w.sites[0].npc));
});
test('cross-campaign visual positions enter at spawn, move one tile, never teleport',()=>{
 assert.ok(sharedPositionAllowed(undefined,{x:0,y:0}));assert.ok(!sharedPositionAllowed(undefined,{x:7,y:5}));assert.ok(sharedPositionAllowed({x:1,y:1},{x:1,y:2}));assert.ok(!sharedPositionAllowed({x:1,y:1},{x:2,y:2}));assert.ok(!sharedPositionAllowed({x:7,y:5},{x:8,y:5}));
});
test('d20 combat uses attack total, defense, critical damage, range, line of sight and turn limit',()=>{
 const a={...newToken(),id:'a',x:1,y:1,team:'player' as const,initiative:20},b={...newToken(),id:'b',x:4,y:1,hp:10,initiative:10};
 const s:BattleState={name:'Test',width:8,height:6,round:1,turnId:a.id,movesLeft:4,tokens:[a,b],blocked:[],actions:[]};
 assert.deepEqual(attackResult(s,a,b,n=>n===20?10:4),{face:10,total:12,hit:true,damage:4,remaining:6});assert.equal(attackResult(s,a,b,()=>1).hit,false);assert.equal(attackResult(s,a,b,n=>n===20?20:3).damage,6);
 s.attacked=true;assert.throws(()=>attackResult(s,a,b));advanceTurn(s);assert.equal(s.attacked,false);assert.equal(s.turnId,b.id);s.turnId=a.id;s.blocked=[{x:2,y:1}];assert.throws(()=>attackResult(s,a,b),/sight/);
 assert.equal(battleAction.safeParse({action:'attack',revision:1,id:'invalid',targetId:'invalid'}).success,false);
});
test('automatic mode remains unavailable for free or oversized campaigns',()=>{
 const gm={user_id:'gm',role:'gm'},players=Array.from({length:9},(_,i)=>({user_id:String(i),role:'player'}));
 assert.equal(automaticAllowed('free','automatic',[gm]),false);assert.equal(automaticAllowed('hyperspace','automatic',[gm,...players]),false);assert.equal(automaticAllowed('hyperspace','automatic',[gm,...players.slice(0,8)]),true);
});
test('migration uses additive MariaDB compatible tables with no generated columns',()=>{
 const sql=readFileSync(new URL('../migrations/013_galactic_world.sql',import.meta.url),'utf8');const statements=sql.split(';').map(s=>s.trim()).filter(Boolean);assert.equal(statements.length,4);for(const q of statements){assert.match(q,/^CREATE TABLE IF NOT EXISTS/);assert.match(q,/ENGINE=InnoDB DEFAULT CHARSET=utf8mb4$/);assert.doesNotMatch(q,/ALTER TABLE|DROP TABLE|GENERATED ALWAYS/i);}
});
