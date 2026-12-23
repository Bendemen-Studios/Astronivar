import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {freshPolitics,applyPolitics,politicalAction,politicalCycle,taxOnProfit,embargoed,voterIds,voteCounts,dayAt,type PoliticalContext,type PoliticalAction} from '../src/server/politics-rules.js';
import {politicalColors,relationKey,type PoliticalState} from '../src/shared/politics.js';
const ids=Array.from({length:10},()=>randomUUID()),[a,b,c,site,site2,fleet,faction,userA,userB,userC]=ids;
const now=Date.parse('2026-12-23T12:00:00Z');
const ctx=(extra:Partial<PoliticalContext>={}):PoliticalContext=>({gm:true,automatic:false,paused:false,player:true,userId:userA,gmUserId:userA,eligibleUsers:new Set([userA,userB,userC]),characters:[{id:a,name:'A',ownerId:userA,active:true},{id:b,name:'B',ownerId:userB,active:true},{id:c,name:'C',ownerId:userC,active:true}],sites:new Set([site,site2]),factions:new Set([faction]),fleets:new Set([fleet]),ownedSites:new Set([site]),ownedFleets:new Set([fleet]),now,...extra});
const run=(s:PoliticalState,body:Record<string,unknown>,context=ctx())=>applyPolitics(s,politicalAction.parse({revision:1,...body}),context);
const create=(s:PoliticalState,leader=a,name='Union',form='republic',context=ctx())=>run(s,{action:'create',name,form,color:politicalColors[0],leader,factionId:null},context);
test('governments are campaign-local, unique and created only with permitted active leaders',()=>{
 const s=create(freshPolitics());assert.equal(s.governments[0].leader,a);assert.equal(s.governments[0].treasury,0);
 assert.throws(()=>create(s,b,'union'),/already exists/);
 assert.throws(()=>create(s,a,'Other'),/already belongs/);
 assert.throws(()=>create(freshPolitics(),a,'X','republic',ctx({gm:false,automatic:false})),/eligible/);
 assert.throws(()=>create(freshPolitics(),b,'X','republic',ctx({gm:false,automatic:true})),/own leader/);
 assert.throws(()=>create(freshPolitics(),a,'X','republic',ctx({paused:true})),/paused/);
 assert.throws(()=>create(freshPolitics(),randomUUID()),/active campaign/);
});
test('territory cannot overlap and automatic self-claims require existing holdings',()=>{
 let s=create(freshPolitics());s=create(s,b,'Other');const [g,h]=s.governments;
 const player=ctx({gm:false,automatic:true});
 s=run(s,{action:'territory',governmentId:g.id,siteId:site,claim:true},player);
 assert.equal(s.territories[site],g.id);
 assert.throws(()=>run(s,{action:'territory',governmentId:h.id,siteId:site,claim:true}),/already governed/);
 assert.throws(()=>run(s,{action:'territory',governmentId:g.id,siteId:site2,claim:true},player),/owned holding/);
 assert.throws(()=>run(s,{action:'territory',governmentId:g.id,siteId:randomUUID(),claim:true}),/visible/);
 assert.equal(run(s,{action:'territory',governmentId:g.id,siteId:site,claim:false}).territories[site],undefined);
});
test('state fleet affiliation does not grant control or permit double assignment',()=>{
 let s=create(freshPolitics());const g=s.governments[0];s=run(s,{action:'fleet',governmentId:g.id,fleetId:fleet,assign:true},ctx({gm:false,automatic:true}));
 assert.equal(s.fleetAssignments[fleet],g.id);assert.throws(()=>run(s,{action:'fleet',governmentId:g.id,fleetId:fleet,assign:true}),/already affiliated/);
 assert.throws(()=>run(s,{action:'fleet',governmentId:g.id,fleetId:fleet,assign:false},ctx({gm:false,automatic:true,ownedFleets:new Set()})),/ownership/);
});
test('diplomatic offers require opposite-side authority and embargoes block only governed-market counterpart',()=>{
 let s=create(freshPolitics());s=create(s,b,'Other');const [g,h]=s.governments;
 s=run(s,{action:'treaty',governmentId:g.id,targetId:h.id,kind:'trade'});
 const id=s.treaties[0].id;
 assert.throws(()=>run(s,{action:'respond',treatyId:id,accept:true},ctx({gm:false,automatic:true})),/not permitted/);
 s=run(s,{action:'respond',treatyId:id,accept:true},ctx({gm:false,automatic:true,userId:userB}));assert.equal(s.treaties[0].status,'active');assert.equal(s.relations[relationKey(g.id,h.id)],10);
 s=run(s,{action:'territory',governmentId:g.id,siteId:site,claim:true});
 s=run(s,{action:'treaty',governmentId:g.id,targetId:h.id,kind:'embargo'});
 assert.equal(embargoed(s,site,b),true);assert.equal(embargoed(s,site,a),false);assert.equal(embargoed(s,site2,b),false);
 assert.throws(()=>run(s,{action:'endTreaty',governmentId:h.id,treatyId:s.treaties[1].id}),/unavailable/);
 s=run(s,{action:'endTreaty',governmentId:g.id,treatyId:s.treaties[1].id});assert.equal(embargoed(s,site,b),false);
});
test('one vote per eligible account, council changes frozen until ballot closes, tax applied only when passed',()=>{
 let s=create(freshPolitics());const g=s.governments[0];s=run(s,{action:'council',governmentId:g.id,members:[a,b,c]});
 s=run(s,{action:'proposeTax',governmentId:g.id,tax:20,hours:1});
 const p=s.proposals[0];assert.throws(()=>run(s,{action:'resolve',proposalId:p.id}),/still open/);
 assert.throws(()=>run(s,{action:'council',governmentId:g.id,members:[a]}),/current ballot/);
 s=run(s,{action:'vote',proposalId:p.id,yes:false});s=run(s,{action:'vote',proposalId:p.id,yes:true});
 s=run(s,{action:'vote',proposalId:p.id,yes:true},ctx({gm:false,userId:userB}));
 assert.equal(Object.keys(s.proposals[0].votes).length,2);
 assert.throws(()=>run(s,{action:'vote',proposalId:p.id,yes:true},ctx({gm:false,player:true,userId:randomUUID()})),/voting permission/);
 const late=ctx({now:now+3600000});s=run(s,{action:'resolve',proposalId:p.id},late);
 assert.equal(s.governments[0].tax,20);assert.deepEqual(s.proposals[0].result,{yes:2,no:0,quorum:2});
 assert.throws(()=>run(s,{action:'resolve',proposalId:p.id},late),/already resolved/);
});
test('same account with two characters gets one vote; lost eligibility is excluded',()=>{
 let s=create(freshPolitics());const g=s.governments[0];s=run(s,{action:'council',governmentId:g.id,members:[a,b,c]});
 const chars=ctx().characters.map(x=>x.id===b?{...x,ownerId:userA}:x);
 const context=ctx({characters:chars,eligibleUsers:new Set([userA])});
 assert.equal(voterIds(s.governments[0],context).size,1);
});
test('monarchy leader approval controls tax; elections require a majority',()=>{
 let s=create(freshPolitics(),a,'Crown','monarchy');const g=s.governments[0];s=run(s,{action:'council',governmentId:g.id,members:[a,b,c]});
 s=run(s,{action:'proposeTax',governmentId:g.id,tax:25,hours:1});s=run(s,{action:'vote',proposalId:s.proposals[0].id,yes:true});s=run(s,{action:'resolve',proposalId:s.proposals[0].id},ctx({now:now+3600000}));assert.equal(s.governments[0].tax,25);
 s=run(s,{action:'proposeElection',governmentId:g.id,candidate:b,hours:1},ctx({now:now+3600000}));const p=s.proposals[1];s=run(s,{action:'vote',proposalId:p.id,yes:true},ctx({now:now+3600000}));s=run(s,{action:'resolve',proposalId:p.id},ctx({now:now+7200000}));assert.equal(s.governments[0].leader,a);
});
test('tax is integer split of positive net property profit, bounded by treasury capacity',()=>{
 let s=create(freshPolitics());const g=s.governments[0];s=run(s,{action:'territory',governmentId:g.id,siteId:site,claim:true});s.governments[0].tax=20;
 assert.equal(taxOnProfit(s,site,24,now),4);assert.equal(s.governments[0].treasury,4);assert.equal(taxOnProfit(s,site,-10,now),0);assert.equal(taxOnProfit(s,site2,100,now),0);
});
test('daily politics runs once per campaign UTC date and advances only bounded political state',()=>{
 const s=create(freshPolitics());politicalCycle(s,ctx());assert.equal(s.lastCycle,dayAt(now));assert.ok([48,52].includes(s.governments[0].stability));assert.throws(()=>politicalCycle(s,ctx()),/already advanced/);
});
test('action schema rejects arbitrary effects, excessive tax and malformed references',()=>{
 assert.equal(politicalAction.safeParse({revision:1,action:'proposeTax',governmentId:a,tax:26,hours:1}).success,false);
 assert.equal(politicalAction.safeParse({revision:1,action:'vote',proposalId:a,yes:true,credits:999}).success,false);
 assert.equal(politicalAction.safeParse({revision:1,action:'territory',siteId:'fake',governmentId:a,claim:true}).success,false);
});
