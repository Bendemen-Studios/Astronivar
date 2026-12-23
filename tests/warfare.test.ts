import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {freshPolitics,applyPolitics,politicalAction,type PoliticalContext} from '../src/server/politics-rules.js';
import {applyWarfare,warAction,activeBlockade,fleetPower,warDamage,type WarContext,type WarFleet} from '../src/server/warfare-rules.js';
import {politicalColors,relationKey,type PoliticalState} from '../src/shared/politics.js';
import {defaultShipStats} from '../src/shared/model.js';
const [a,b,u,v,site,site2,fid,did,ship,defship]=Array.from({length:10},()=>randomUUID());
const now=Date.parse('2026-12-23T12:00:00Z');
const base:PoliticalContext={gm:true,automatic:false,paused:false,player:true,userId:u,gmUserId:u,eligibleUsers:new Set([u,v]),characters:[{id:a,name:'A',ownerId:u,active:true},{id:b,name:'B',ownerId:v,active:true}],sites:new Set([site,site2]),factions:new Set(),fleets:new Set([fid,did]),ownedSites:new Set(),ownedFleets:new Set([fid]),now};
const pol=(p:PoliticalState,body:Record<string,unknown>)=>applyPolitics(p,politicalAction.parse({revision:1,...body}),base);
function fixture(){
 let p=freshPolitics();for(const [leader,name] of [[a,'Union'],[b,'League']])p=pol(p,{action:'create',name,leader,form:'republic',color:politicalColors[0],factionId:null});const [g,h]=p.governments;g.treasury=1000;h.treasury=1000;
 p.territories[site]=h.id;p.territories[site2]=g.id;p.fleetAssignments[fid]=g.id;p.fleetAssignments[did]=h.id;
 const make=(id:string,governmentId:string,commanderId:string,ownerUser:string,shipId:string):WarFleet=>({id,name:id,governmentId,commanderId,ownerUser,commandable:true,ships:[{id:shipId,locationId:site,visible:true,status:'active',stats:defaultShipStats(),crewIds:[commanderId],battle:false}]});
 const fleets=[make(fid,g.id,a,u,ship),make(did,h.id,b,v,defship)];
 const c:WarContext={...base,warFleets:fleets};
 const act=(state:PoliticalState,body:Record<string,unknown>,context=c,roll=()=>20)=>applyWarfare(state,warAction.parse({revision:1,...body}),context,roll);
 const declare=()=>act(p,{action:'declare',governmentId:g.id,targetId:h.id,name:'Border conflict'}).state;
 const attack=(state:PoliticalState,context=c)=>act(state,{action:'attack',warId:state.warfare!.wars[0].id,governmentId:g.id,siteId:site,fleetId:fid},context).state;
 function resolve(state:PoliticalState,context=c,defenderFleetId:string|null=did,rolls=[20,1]){return act(state,{action:'resolve',operationId:state.warfare!.operations[0].id,defenderFleetId},context,()=>rolls.shift()!);}
 return {p,g,h,c,act,declare,attack,resolve};
}
test('war declarations require authority and no protective treaty, duplicate wars rejected',()=>{
 const {p,g,h,c,act,declare}=fixture();const s=declare();assert.equal(s.relations[relationKey(g.id,h.id)],-100);
 assert.throws(()=>act(s,{action:'declare',governmentId:h.id,targetId:g.id,name:'Duplicate'}),/already exists/);
 assert.throws(()=>act(p,{action:'declare',governmentId:g.id,targetId:h.id,name:'Conflict'},{...c,gm:false}),/permission/);
 p.treaties.push({id:randomUUID(),from:g.id,to:h.id,kind:'peace',status:'active',day:'2026-12-23'});assert.throws(declare,/End active/);
 assert.throws(()=>pol(s,{action:'treaty',governmentId:g.id,targetId:h.id,kind:'peace'}),/Warfare/);
 assert.throws(()=>pol(s,{action:'territory',governmentId:h.id,siteId:site,claim:false}),/active war/);
});
test('fortification costs treasury credits, limit three and no enemy fortification',()=>{
 const {p,g,h,act}=fixture();let s=p;for(let i=1;i<=3;i++){s=act(s,{action:'fortify',governmentId:h.id,siteId:site}).state;assert.equal(s.warfare!.fortifications[site],i);}
 assert.equal(s.governments[1].treasury,100);assert.throws(()=>act(s,{action:'fortify',governmentId:h.id,siteId:site}),/maximum/);
 assert.throws(()=>act(p,{action:'fortify',governmentId:g.id,siteId:site}),/controlled/);
});
test('attack requires a present operational affiliated fleet, correct enemy site and authority',()=>{
 const {g,c,act,declare,attack}=fixture();const s=declare(),w=s.warfare!.wars[0];
 assert.throws(()=>act(s,{action:'attack',warId:w.id,governmentId:g.id,siteId:site2,fleetId:fid}),/enemy territory/);
 assert.throws(()=>attack(s,{...c,warFleets:c.warFleets.map(f=>({...f,commandable:false}))}),/ownership/);
 assert.throws(()=>attack(s,{...c,warFleets:c.warFleets.map(f=>({...f,ships:f.ships.map(sh=>({...sh,locationId:site2}))}))}),/not ready/);
 assert.throws(()=>attack(s,{...c,paused:true}),/permission/);
 const pending=attack(s);assert.throws(()=>attack(pending),/pending operation/);
});
test('contested victory changes territory, fortification, stability and actual fuel/hull',()=>{
 const {g,h,c,act,declare,attack,resolve}=fixture();let s=declare();s=act(s,{action:'fortify',governmentId:h.id,siteId:site}).state;s=attack(s);
 const r=resolve(s,c,did,[20,1]);assert.equal(r.state.territories[site],g.id);assert.equal(r.state.warfare!.fortifications[site],undefined);assert.equal(r.state.warfare!.operations[0].status,'captured');assert.equal(r.state.warfare!.wars[0].victories[g.id],1);assert.equal(r.state.governments[0].stability,52);assert.equal(r.state.governments[1].stability,45);
 assert.equal(r.changes.length,2);assert.equal(r.changes[0].stats.fuel,19);assert.equal(r.changes[0].stats.hull,9);assert.equal(r.changes[1].stats.hull,8);assert.throws(()=>resolve(r.state),/Pending assault/);
});
test('ties favor defense, fortified defender has bonus, loss never transfers territory',()=>{
 const {h,c,declare,attack,resolve}=fixture();const s=attack(declare());const r=resolve(s,c,did,[10,10]);assert.equal(r.state.territories[site],h.id);assert.equal(r.state.warfare!.operations[0].status,'repelled');assert.equal(r.changes[0].stats.hull,8);assert.equal(r.changes[1].stats.hull,9);
 assert.equal(fleetPower(c.warFleets[0]),4);
 const f=structuredClone(c.warFleets[0]);f.ships[0].stats.hull=1;f.ships[0].stats.shield=1;const changed=warDamage(f,2);assert.equal(changed[0].stats.hull,0);assert.equal(changed[0].status,'damaged');
});
test('contested player assault must be resolved by involved defender or GM; cannot omit defenders',()=>{
 const {c,declare,attack,resolve}=fixture();const player={...c,gm:false,automatic:true,warFleets:c.warFleets.map(f=>({...f,commandable:f.id===fid}))};const s=attack(declare(),player);
 assert.throws(()=>resolve(s,player,null),/defending fleet/);assert.throws(()=>resolve(s,player,did),/Defending fleet owner/);
 const target={...c,gm:false,automatic:true,userId:v,warFleets:c.warFleets.map(f=>({...f,commandable:f.id===did}))};assert.equal(resolve(s,target).state.warfare!.operations[0].status,'captured');
 const changed={...target,warFleets:target.warFleets.map(f=>f.id===fid?{...f,ownerUser:v}:f)};assert.throws(()=>resolve(s,changed),/authority changed/);
});
test('unopposed operation still rolls against territorial defense and expires next day',()=>{
 const {c,declare,attack,resolve}=fixture();const noDef={...c,warFleets:[c.warFleets[0]]};const state=attack(declare(),noDef);assert.equal(resolve(state,noDef,null).state.warfare!.operations[0].status,'captured');assert.throws(()=>resolve(state,{...noDef,now:now+86400000},null),/Pending assault/);
});
test('blockades use fleet fuel and only apply to enemy members at target site through UTC day',()=>{
 const {g,h,c,act,declare,attack}=fixture();const s=declare(),w=s.warfare!.wars[0];const r=act(s,{action:'blockade',warId:w.id,governmentId:g.id,siteId:site,fleetId:fid});
 assert.ok(activeBlockade(r.state,site,b,'2026-12-23'));assert.equal(activeBlockade(r.state,site,a,'2026-12-23'),undefined);assert.equal(activeBlockade(r.state,site,b,'2026-12-24'),undefined);assert.equal(r.changes[0].stats.fuel,19);assert.throws(()=>attack(r.state),/already performed/);
 assert.ok(!activeBlockade({...r.state,fleetAssignments:{}},site,b,'2026-12-23'));
});
test('peace requires other party and clears pending operations and blockades; surrender ends war',()=>{
 const {g,h,act,declare,attack}=fixture();let s=attack(declare());const w=s.warfare!.wars[0];s=act(s,{action:'peaceOffer',warId:w.id,governmentId:g.id}).state;
 assert.throws(()=>act(s,{action:'peaceResponse',warId:w.id,governmentId:g.id,accept:true}),/opposing/);
 const end=act(s,{action:'peaceResponse',warId:w.id,governmentId:h.id,accept:true}).state;assert.equal(end.warfare!.wars[0].status,'peace');assert.equal(end.warfare!.operations[0].status,'cancelled');assert.equal(end.treaties.at(-1)?.kind,'peace');
 const surrendered=act(s,{action:'surrender',warId:w.id,governmentId:h.id}).state;assert.equal(surrendered.warfare!.wars[0].surrenderedBy,h.id);assert.equal(surrendered.territories[site],h.id);
});
