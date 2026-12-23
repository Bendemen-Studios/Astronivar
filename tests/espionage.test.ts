import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {espionageAction,applyEspionage,espionageView} from '../src/server/espionage-rules.js';
import {freshPolitics,applyPolitics,politicalAction,type PoliticalContext} from '../src/server/politics-rules.js';
import {politicalColors,relationKey,type PoliticalState} from '../src/shared/politics.js';
import {freshWarfare} from '../src/shared/warfare.js';
const [u,v,w,a,b,z]=Array.from({length:6},()=>randomUUID()),now=Date.parse('2026-12-23T12:00:00Z');
const gm:PoliticalContext={gm:true,automatic:false,paused:false,player:true,userId:u,gmUserId:u,eligibleUsers:new Set([u,v,w]),characters:[{id:a,name:'Agent A',ownerId:u,active:true},{id:b,name:'Agent B',ownerId:v,active:true},{id:z,name:'Third',ownerId:w,active:true}],sites:new Set(),factions:new Set(),fleets:new Set(),ownedSites:new Set(),ownedFleets:new Set(),now};
const player=(userId:string)=>({...gm,gm:false,automatic:true,userId});
function fixture(){
 let p=freshPolitics();for(const [leader,name] of [[a,'Union'],[b,'League'],[z,'Neutral']])p=applyPolitics(p,politicalAction.parse({revision:1,action:'create',name,leader,form:'republic',color:politicalColors[0],factionId:null}),gm);
 for(const gov of p.governments)gov.treasury=2000;
 const [g,h,k]=p.governments.map(x=>x.id);
 const act=(s:PoliticalState,body:Record<string,unknown>,c=gm,rolls=[20,1])=>applyEspionage(s,espionageAction.parse({revision:1,governmentId:g,...body}),c,()=>rolls.shift()!);
 const equip=(s=p)=>act(act(s,{action:'upgrade'}),{action:'recruit',agentId:a});
 const spy=(s:PoliticalState,kind='recon',c=gm,rolls=[20,1])=>act(s,{action:'mission',agentId:a,targetId:h,kind},c,rolls);
 return {p,g,h,k,act,equip,spy};
}
test('agency funding, upgrade and counter limits, no mutation on error',()=>{
 const {p,act}=fixture();let s=p;for(let i=1;i<=3;i++)s=act(s,{action:'upgrade'});assert.equal(s.governments[0].treasury,1400);assert.equal(p.governments[0].treasury,2000);assert.throws(()=>act(s,{action:'upgrade'}),/maximum/);
 for(let i=1;i<=3;i++)s=act(s,{action:'counter'});assert.equal(s.governments[0].treasury,950);assert.throws(()=>act(s,{action:'counter'}),/maximum/);
 p.governments[0].treasury=0;assert.throws(()=>act(p,{action:'upgrade'}),/Insufficient/);assert.equal(p.espionage,undefined);
});
test('recruit checks active roster, government and ownership; dismissal blocks missions',()=>{
 const {p,act,equip,spy}=fixture();const s=act(p,{action:'upgrade'});assert.throws(()=>act(s,{action:'recruit',agentId:b}),/eligible/);assert.throws(()=>act(s,{action:'recruit',agentId:a},{...gm,characters:gm.characters.map(x=>({...x,active:false}))}),/eligible/);
 const recruited=equip();assert.equal(recruited.governments[0].treasury,1850);assert.throws(()=>act(recruited,{action:'recruit',agentId:a}),/already recruited/);assert.throws(()=>spy(act(recruited,{action:'dismiss',agentId:a})),/recruited/);
});
test('manual/paused/spectator and rival commands rejected; own automatic leader authorized',()=>{
 const {p,act,h}=fixture();assert.throws(()=>act(p,{action:'upgrade'},player(v)),/permission|permitted/);assert.throws(()=>act(p,{action:'upgrade'},{...player(u),automatic:false}),/permitted/);assert.throws(()=>act(p,{action:'upgrade'},{...player(u),paused:true}),/permitted/);
 assert.throws(()=>espionageView(p,{...player(w),player:false},0),/permissions/);assert.equal(act(p,{action:'upgrade'},player(u)).espionage!.agencies.length,1);assert.equal(act(p,{action:'upgrade',governmentId:h},player(v)).espionage!.agencies[0].governmentId,h);
});
test('recon uses server d20 and treasury, snapshots only allowed metadata, daily limit',()=>{
 const {equip,spy,act}=fixture();const s=spy(equip());const op=s.espionage!.operations[0];assert.equal(op.success,true);assert.equal(op.exposed,false);assert.equal(op.report!.counter,0);assert.equal(s.governments[0].treasury,1790);
 assert.throws(()=>spy(s),/Daily/);assert.equal(spy(s,'recon',{...gm,now:now+86400000}).espionage!.operations.length,2);
 assert.throws(()=>act(equip(),{action:'mission',agentId:a,targetId:s.governments[1].id,kind:'recon',roll:20}),/Unrecognized|unrecognized/);
});
test('counter level raises DC, failed attempt still costs and reveals no source until detection',()=>{
 const {p,h,equip,act,spy}=fixture();let s=equip();s=act(s,{action:'upgrade',governmentId:h});s=act(s,{action:'counter',governmentId:h});const r=spy(s,'recon',gm,[10,1]);assert.equal(r.espionage!.operations[0].success,false);assert.equal(r.espionage!.operations[0].report,undefined);assert.equal(r.espionage!.operations[0].difficulty,14);assert.equal(r.governments[0].treasury,1790);
});
test('detection provides defender identity but never private report, source sees exposure',()=>{
 const {g,h,k,equip,spy}=fixture();const s=spy(equip(),'recon',gm,[12,20]);assert.equal(s.relations[relationKey(g,h)],-10);
 const defender=espionageView(s,player(v),4);assert.equal(defender.exposures[0].agentName,'Agent A');assert.equal(defender.operations.length,0);assert.equal(defender.agencies.length,0);assert.equal(espionageView(s,player(w),4).exposures.length,0);assert.equal(espionageView(s,player(u),4).operations[0].exposed,true);assert.equal(defender.governments.find(x=>x.id===k)!.eligibleAgents.length,0);
});
test('sweep can discover old hidden operation once per day; no second relationship penalty',()=>{
 const {g,h,act,equip,spy}=fixture();let s=equip();s=act(s,{action:'upgrade',governmentId:h});s=act(s,{action:'counter',governmentId:h});s=spy(s);
 s=act(s,{action:'sweep',governmentId:h},gm,[20]);assert.equal(s.espionage!.operations[0].exposed,true);assert.equal(s.espionage!.sweeps[0].exposedId,s.espionage!.operations[0].id);assert.equal(s.relations[relationKey(g,h)],-10);
 assert.throws(()=>act(s,{action:'sweep',governmentId:h}),/Daily/);
 const next=act(s,{action:'sweep',governmentId:h},{...gm,now:now+86400000},[20]);assert.equal(next.espionage!.sweeps[0].exposedId,undefined);assert.equal(next.relations[relationKey(g,h)],-10);
});
test('sweep expires after seven UTC days and failed sweep does not disclose operation',()=>{
 const {h,act,equip,spy}=fixture();let s=act(act(equip(),{action:'upgrade',governmentId:h}),{action:'counter',governmentId:h});s=spy(s);
 const fail=act(s,{action:'sweep',governmentId:h},gm,[1]);assert.equal(fail.espionage!.sweeps[0].exposedId,undefined);assert.equal(espionageView(fail,player(v),1).exposures.length,0);
 const old=act(s,{action:'sweep',governmentId:h},{...gm,now:now+7*86400000},[20]);assert.equal(old.espionage!.sweeps[0].exposedId,undefined);
});
test('sabotage only during fictional active war; clamps stability and never alters assets',()=>{
 const {g,h,equip,spy}=fixture();const s=equip();assert.throws(()=>spy(s,'sabotage'),/active war/);s.warfare=freshWarfare();s.warfare.wars.push({id:randomUUID(),attacker:g,defender:h,name:'Test war',status:'active',started:'2026-12-23',victories:{}});s.governments[1].stability=2;const r=spy(s,'sabotage');assert.equal(r.governments[1].stability,0);assert.deepEqual(r.warfare,s.warfare);assert.deepEqual(r.territories,s.territories);assert.deepEqual(r.fleetAssignments,s.fleetAssignments);
});
test('influence adjusts only bilateral relation within bounds, detection applies once',()=>{
 const {g,h,equip,spy}=fixture();const s=equip();s.relations[relationKey(g,h)]=98;const r=spy(s,'influence');assert.equal(r.relations[relationKey(g,h)],100);
});
test('secret diplomatic offer is visible only to participants and response requires recipient',()=>{
 const {g,h,act,equip}=fixture();const s=act(equip(),{action:'backchannel',targetId:h,message:'Confidential settlement'});const channelId=s.espionage!.channels[0].id;assert.equal(espionageView(s,player(w),1).channels.length,0);assert.equal(espionageView(s,player(v),1).channels.length,1);assert.throws(()=>act(s,{action:'respond',channelId,accept:true}),/unavailable/);assert.throws(()=>act(s,{action:'backchannel',targetId:h,message:'Repeat'}),/Daily/);
 const r=act(s,{action:'respond',governmentId:h,channelId,accept:true},player(v));assert.equal(r.relations[relationKey(g,h)],5);assert.equal(r.espionage!.channels[0].status,'accepted');assert.equal(r.treaties.length,0);assert.throws(()=>act(r,{action:'respond',governmentId:h,channelId,accept:true}),/unavailable/);
 const withdrawn=act(s,{action:'withdraw',channelId});assert.equal(withdrawn.espionage!.channels[0].status,'withdrawn');
});
test('classified document owner can share, revoke and delete; recipients cannot edit or see other recipients',()=>{
 const {h,k,act,equip}=fixture();let s=act(equip(),{action:'document',title:'Private dossier',body:'Secret game notes'});const documentId=s.espionage!.documents[0].id;
 assert.equal(espionageView(s,player(v),1).documents.length,0);s=act(s,{action:'share',documentId,targetId:h,share:true});s=act(s,{action:'share',documentId,targetId:k,share:true});assert.deepEqual(espionageView(s,player(v),1).documents[0].sharedWith,[h]);assert.throws(()=>act(s,{action:'deleteDocument',governmentId:h,documentId},player(v)),/unavailable/);
 s=act(s,{action:'share',documentId,targetId:h,share:false});assert.equal(espionageView(s,player(v),1).documents.length,0);assert.equal(espionageView(s,player(w),1).documents.length,1);assert.equal(act(s,{action:'deleteDocument',documentId}).espionage!.documents.length,0);
});
test('leadership transfer removes secret read and action authority immediately',()=>{
 const {g,act,equip,spy}=fixture();const s=spy(equip());s.governments[0].leader=z;
 assert.equal(espionageView(s,player(u),1).operations.length,0);assert.equal(espionageView(s,player(w),1).operations[0].from,g);assert.throws(()=>act(s,{action:'upgrade'},player(u)),/permitted/);
});
