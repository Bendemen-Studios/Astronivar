import {activeWar,isAtWar} from '../shared/warfare.js';
import {z} from 'zod';
import {randomUUID,createHash} from 'node:crypto';
import {MAX_CREDITS} from '../shared/model.js';
import {governmentForms,politicalColors,treatyKinds,relationKey,type Government,type PoliticalState,type Proposal,type PoliticalEvent} from '../shared/politics.js';
import {AssetError,nextBalance} from './asset-rules.js';
const uuid=z.string().uuid().transform(v=>v.toLowerCase()),rev=z.number().int().min(0).max(2147483647),tax=z.number().int().min(0).max(25),text=(max:number)=>z.string().trim().min(1).max(max);
export const politicalAction=z.discriminatedUnion('action',[
 z.object({revision:rev,action:z.literal('create'),name:text(100),form:z.enum(governmentForms),color:z.enum(politicalColors),leader:uuid,factionId:uuid.nullable()}).strict(),
 z.object({revision:rev,action:z.literal('council'),governmentId:uuid,members:z.array(uuid).max(24)}).strict(),
 z.object({revision:rev,action:z.literal('appoint'),governmentId:uuid,leader:uuid}).strict(),
 z.object({revision:rev,action:z.literal('territory'),governmentId:uuid,siteId:uuid,claim:z.boolean()}).strict(),
 z.object({revision:rev,action:z.literal('fleet'),governmentId:uuid,fleetId:uuid,assign:z.boolean()}).strict(),
 z.object({revision:rev,action:z.literal('treaty'),governmentId:uuid,targetId:uuid,kind:z.enum(treatyKinds)}).strict(),
 z.object({revision:rev,action:z.literal('respond'),treatyId:uuid,accept:z.boolean()}).strict(),
 z.object({revision:rev,action:z.literal('endTreaty'),governmentId:uuid,treatyId:uuid}).strict(),
 z.object({revision:rev,action:z.literal('proposeTax'),governmentId:uuid,tax,hours:z.number().int().min(1).max(168)}).strict(),
 z.object({revision:rev,action:z.literal('proposeLaw'),governmentId:uuid,law:text(300),hours:z.number().int().min(1).max(168)}).strict(),
 z.object({revision:rev,action:z.literal('proposeElection'),governmentId:uuid,candidate:uuid,hours:z.number().int().min(1).max(168)}).strict(),
 z.object({revision:rev,action:z.literal('vote'),proposalId:uuid,yes:z.boolean()}).strict(),
 z.object({revision:rev,action:z.literal('resolve'),proposalId:uuid}).strict(),
 z.object({revision:rev,action:z.literal('subsidy'),governmentId:uuid,holdingId:uuid,amount:z.number().int().min(1).max(MAX_CREDITS)}).strict(),
 z.object({revision:rev,action:z.literal('automation'),enabled:z.boolean()}).strict(),
 z.object({revision:rev,action:z.literal('cycle')}).strict()
]);
export type PoliticalAction=z.infer<typeof politicalAction>;
export const freshPolitics=():PoliticalState=>({governments:[],territories:{},fleetAssignments:{},treaties:[],proposals:[],relations:{},events:[],automation:false,lastCycle:null});
export const dayAt=(now=Date.now())=>new Date(now).toISOString().slice(0,10);
export const nextDay=(day:string)=>Date.parse(day+'T00:00:00Z')+86400000;
export function needPolitics(ok:unknown,message:string,status=409):asserts ok{if(!ok)throw new AssetError(status,message);}
export function government(s:PoliticalState,id:string){const g=s.governments.find(x=>x.id===id);needPolitics(g,'Government not found',404);return g;}
export type Politician={id:string;ownerId:string|null;active:boolean;name:string};
export type PoliticalContext={gm:boolean;automatic:boolean;paused:boolean;player:boolean;userId:string;gmUserId:string|null;eligibleUsers:Set<string>;characters:Politician[];sites:Set<string>;factions:Set<string>;fleets:Set<string>;ownedSites:Set<string>;ownedFleets:Set<string>;now:number};
export function canGovern(g:Government,c:PoliticalContext){return !c.paused&&(c.gm||c.automatic&&c.player&&c.characters.some(x=>x.id===g.leader&&x.active&&x.ownerId===c.userId));}
export function voterIds(g:Government,c:PoliticalContext){return new Set(c.characters.filter(x=>g.members.includes(x.id)&&x.active).map(x=>x.ownerId??c.gmUserId).filter((id):id is string=>!!id&&c.eligibleUsers.has(id)));}
export function canVote(g:Government,c:PoliticalContext){return !c.paused&&voterIds(g,c).has(c.userId);}
export function quorum(g:Government,voters:number){return g.form==='council'?Math.max(1,Math.ceil(voters*2/3)):Math.max(1,Math.floor(voters/2)+1);}
export function voteCounts(p:Proposal,g:Government,c:PoliticalContext){if(p.result)return p.result;const allowed=voterIds(g,c);let yes=0,no=0;for(const [id,v] of Object.entries(p.votes))if(allowed.has(id)){if(v)yes++;else no++;}return {yes,no,quorum:g.form==='monarchy'&&p.kind!=='election'?1:quorum(g,allowed.size)};}
export function logPolitics(s:PoliticalState,text:string,now:number){const event:PoliticalEvent={id:randomUUID(),day:dayAt(now),text};s.events=[event,...s.events].slice(0,150);return event;}
function person(c:PoliticalContext,id:string){const p=c.characters.find(x=>x.id===id&&x.active);needPolitics(p,'Choose an active campaign character');return p;}
function availablePerson(s:PoliticalState,g:Government|undefined,c:PoliticalContext,id:string){const p=person(c,id);needPolitics(!s.governments.some(x=>x.id!==g?.id&&x.members.includes(id)),'Character already belongs to another government');return p;}
function control(s:PoliticalState,c:PoliticalContext,id:string){const g=government(s,id);needPolitics(canGovern(g,c),'Government management not permitted',403);return g;}
function shift(s:PoliticalState,a:string,b:string,delta:number){const k=relationKey(a,b);s.relations[k]=Math.max(-100,Math.min(100,(s.relations[k]??0)+delta));}
function status(c:PoliticalContext){needPolitics(!c.paused,'Automatic campaign paused',403);needPolitics(c.gm||c.player,'Insufficient permissions',403);}
function resolve(s:PoliticalState,p:Proposal,c:PoliticalContext){const g=government(s,p.governmentId);needPolitics(p.status==='open','Proposal already resolved');
 const votes=voteCounts(p,g,c),passed=votes.yes>=votes.quorum&&votes.yes>votes.no;
 // Monarchies use an executive GM/leader decision for law/tax via the same published ballot; elections still use majority.
 let ok=passed;
 if(g.form==='monarchy'&&p.kind!=='election'){const leader=c.characters.find(x=>x.id===g.leader&&x.active);const owner=leader&&(leader.ownerId??c.gmUserId);ok=!!owner&&c.eligibleUsers.has(owner)&&p.votes[owner]===true;}
 if(p.kind==='election'&&(!p.candidate||!g.members.includes(p.candidate)||!c.characters.some(x=>x.id===p.candidate&&x.active)))ok=false;
 if(ok&&p.kind==='law'&&g.laws.length>=50)ok=false;
 p.status=ok?'passed':'rejected';p.result=votes;if(ok){if(p.kind==='tax')g.tax=p.tax!;if(p.kind==='law')g.laws.push(p.law!);if(p.kind==='election')g.leader=p.candidate!;}
 logPolitics(s,g.name+': '+p.title+' — '+p.status+' ('+votes.yes+' / '+votes.no+')',c.now);
}
export function politicalCycle(s:PoliticalState,c:PoliticalContext){needPolitics(s.lastCycle!==dayAt(c.now),'Politics already advanced today');s.lastCycle=dayAt(c.now);
 for(const p of s.proposals)if(p.status==='open'&&c.now>=p.deadline)resolve(s,p,c);
 const gs=[...s.governments].sort((a,b)=>a.id.localeCompare(b.id));if(!gs.length)return logPolitics(s,'No governments established yet',c.now);
 const seed=createHash('sha256').update(s.lastCycle+':'+gs.map(g=>g.id).join(':')).digest(),g=gs[seed[0]%gs.length],delta=seed[1]%2===0?2:-2;
 g.stability=Math.max(0,Math.min(100,g.stability+delta));
 const others=gs.filter(x=>x.id!==g.id);if(others.length){const other=others[seed[2]%others.length];shift(s,g.id,other.id,delta*2);
  // Only an NPC-led government (no active player owner) can auto-respond to an outstanding offer.
  const offer=!activeWar(s,g.id,other.id)&&s.treaties.find(t=>t.status==='offered'&&t.to===other.id&&t.from===g.id);
  if(c.automatic&&offer&&c.characters.some(x=>x.id===other.leader&&x.active&&!x.ownerId)){offer.status=(s.relations[relationKey(g.id,other.id)]??0)>=0?'active':'rejected';if(offer.status==='active')shift(s,g.id,other.id,10);logPolitics(s,other.name+' '+offer.status+' '+offer.kind+' offer from '+g.name,c.now);}
  if(c.automatic&&!activeWar(s,g.id,other.id)&&c.characters.some(x=>x.id===g.leader&&x.active&&!x.ownerId)&&s.treaties.length<200&&!s.treaties.some(t=>relationKey(t.from,t.to)===relationKey(g.id,other.id)&&['offered','active'].includes(t.status))){s.treaties.push({id:randomUUID(),from:g.id,to:other.id,kind:'neutrality',status:'offered',day:s.lastCycle});logPolitics(s,g.name+' offered neutrality to '+other.name,c.now);}
 }
 return logPolitics(s,g.name+(delta>0?' reports diplomatic progress (+2 stability)':' faces political unrest (-2 stability)'),c.now);
}
export function applyPolitics(previous:PoliticalState,a:PoliticalAction,c:PoliticalContext){status(c);const s=structuredClone(previous),day=dayAt(c.now);
 switch(a.action){
 case 'create':{needPolitics(c.gm||c.automatic&&c.player,'Only GM or eligible automatic player',403);needPolitics(s.governments.length<20,'Maximum 20 governments');needPolitics(!s.governments.some(g=>g.name.toLowerCase()===a.name.toLowerCase()),'Government name already exists');const leader=availablePerson(s,undefined,c,a.leader);needPolitics(c.gm||leader.ownerId===c.userId,'Choose your own leader',403);needPolitics(!a.factionId||c.factions.has(a.factionId),'Choose a visible campaign faction');needPolitics(!a.factionId||!s.governments.some(g=>g.factionId===a.factionId),'Faction already linked');s.governments.push({id:randomUUID(),name:a.name,form:a.form,color:a.color,leader:a.leader,members:[a.leader],factionId:a.factionId,tax:0,treasury:0,stability:50,laws:[],lastClaim:null});logPolitics(s,a.name+' established',c.now);break;}
 case 'council':{const g=control(s,c,a.governmentId);needPolitics(!s.proposals.some(p=>p.governmentId===g.id&&p.status==='open'),'Resolve current ballot before changing council');needPolitics(new Set(a.members).size===a.members.length,'Duplicate council member');needPolitics(a.members.includes(g.leader),'Council must include leader');for(const id of a.members){const p=availablePerson(s,g,c,id);needPolitics(c.gm||p.ownerId===c.userId||g.members.includes(id),'Only GM may appoint other players',403);}g.members=a.members;logPolitics(s,g.name+' council updated',c.now);break;}
 case 'appoint':{needPolitics(c.gm,'Only GM may appoint a leader',403);const g=government(s,a.governmentId);needPolitics(!s.proposals.some(p=>p.governmentId===g.id&&p.status==='open'),'Resolve current ballot before appointing leader');availablePerson(s,g,c,a.leader);needPolitics(g.members.includes(a.leader)||g.members.length<24,'Council full');g.leader=a.leader;g.members=[...new Set([...g.members,a.leader])];logPolitics(s,g.name+' leader appointed',c.now);break;}
 case 'territory':{const g=control(s,c,a.governmentId);needPolitics(c.sites.has(a.siteId),'Choose a visible location',404);if(a.claim){needPolitics(!s.territories[a.siteId],'Location already governed');needPolitics(Object.values(s.territories).filter(id=>id===g.id).length<20,'Maximum 20 territories per government');needPolitics(c.gm||c.ownedSites.has(a.siteId)&&g.lastClaim!==day,'Automatic claims require an owned holding and one claim per day',403);s.territories[a.siteId]=g.id;g.lastClaim=day;}else{needPolitics(!isAtWar(s,g.id),'Territory cannot be released during an active war');needPolitics(s.territories[a.siteId]===g.id,'Territory is not governed here');delete s.territories[a.siteId];if(s.warfare)delete s.warfare.fortifications[a.siteId];}logPolitics(s,g.name+(a.claim?' claimed territory':' released territory'),c.now);break;}
 case 'fleet':{const g=control(s,c,a.governmentId);needPolitics(c.fleets.has(a.fleetId),'Fleet not found',404);needPolitics(c.gm||c.ownedFleets.has(a.fleetId),'Fleet ownership required',403);if(a.assign){needPolitics(!s.fleetAssignments[a.fleetId],'Fleet already affiliated');s.fleetAssignments[a.fleetId]=g.id;}else{needPolitics(s.fleetAssignments[a.fleetId]===g.id,'Fleet not affiliated here');delete s.fleetAssignments[a.fleetId];}logPolitics(s,g.name+' fleet affiliation updated',c.now);break;}
 case 'treaty':{const g=control(s,c,a.governmentId),target=government(s,a.targetId);needPolitics(g.id!==target.id,'Choose another government');needPolitics(a.kind==='embargo'||!activeWar(s,g.id,target.id),'Use Warfare to negotiate peace before bilateral treaties');needPolitics(s.treaties.length<200,'Treaty limit reached');needPolitics(!s.treaties.some(t=>['offered','active'].includes(t.status)&&t.kind===a.kind&&(a.kind==='embargo'?t.from===g.id&&t.to===target.id:relationKey(t.from,t.to)===relationKey(g.id,target.id))),'Treaty already exists');s.treaties.push({id:randomUUID(),from:g.id,to:target.id,kind:a.kind,status:a.kind==='embargo'?'active':'offered',day});if(a.kind==='embargo')shift(s,g.id,target.id,-20);logPolitics(s,g.name+' '+(a.kind==='embargo'?'imposed embargo on':'offered '+a.kind+' to')+' '+target.name,c.now);break;}
 case 'respond':{const t=s.treaties.find(x=>x.id===a.treatyId);needPolitics(t&&t.status==='offered','Offer unavailable');control(s,c,t.to);needPolitics(!a.accept||!activeWar(s,t.from,t.to),'Use Warfare to negotiate peace first');t.status=a.accept?'active':'rejected';if(a.accept)shift(s,t.from,t.to,10);logPolitics(s,'Diplomatic offer '+t.status,c.now);break;}
 case 'endTreaty':{const g=control(s,c,a.governmentId),t=s.treaties.find(x=>x.id===a.treatyId);needPolitics(t&&(t.status==='active'||t.status==='offered')&&(t.from===g.id||t.to===g.id&&t.kind!=='embargo'),'Treaty unavailable');t.status='ended';logPolitics(s,g.name+' ended '+t.kind,c.now);break;}
 case 'proposeTax':case 'proposeLaw':case 'proposeElection':{const g=control(s,c,a.governmentId);needPolitics(s.proposals.length<200,'Proposal limit reached');needPolitics(!s.proposals.some(p=>p.governmentId===g.id&&p.status==='open'),'Resolve current proposal first');const p:Proposal={id:randomUUID(),governmentId:g.id,kind:a.action==='proposeTax'?'tax':a.action==='proposeLaw'?'law':'election',title:'',deadline:c.now+a.hours*3600000,votes:{},status:'open'};
 if(a.action==='proposeTax'){p.tax=a.tax;p.title='Tax rate: '+a.tax+'%';}else if(a.action==='proposeLaw'){p.law=a.law;p.title='Law: '+a.law;}else{needPolitics(g.members.includes(a.candidate),'Candidate must be on council');person(c,a.candidate);p.candidate=a.candidate;p.title='Leadership election';}
 s.proposals.push(p);logPolitics(s,g.name+' opened '+p.kind+' ballot',c.now);break;}
 case 'vote':{const p=s.proposals.find(x=>x.id===a.proposalId);needPolitics(p&&p.status==='open'&&c.now<p.deadline,'Voting closed');const g=government(s,p.governmentId);needPolitics(canVote(g,c),'Council voting permission required',403);p.votes[c.userId]=a.yes;break;}
 case 'resolve':{const p=s.proposals.find(x=>x.id===a.proposalId);needPolitics(p,'Proposal unavailable');control(s,c,p.governmentId);needPolitics(c.now>=p.deadline,'Voting is still open');resolve(s,p,c);break;}
 case 'subsidy':throw new AssetError(400,'Subsidies require an eligible holding transaction');
 case 'automation':needPolitics(c.gm,'Only GM may configure automation',403);needPolitics(!a.enabled||c.automatic,'Automatic campaign mode required');s.automation=a.enabled;break;
 case 'cycle':needPolitics(c.gm,'Only GM may advance political time',403);politicalCycle(s,c);break;
 }
 return s;
}
export function taxOnProfit(s:PoliticalState,site:string,profit:number,now:number){const g=s.governments.find(g=>g.id===s.territories[site]);if(!g||profit<=0||!g.tax)return 0;const tax=Math.min(MAX_CREDITS-g.treasury,Math.floor(profit*g.tax/100));if(tax>0){g.treasury=nextBalance(g.treasury,tax);logPolitics(s,g.name+' received '+tax+' cr property tax',now);}return tax;}
export function embargoed(s:PoliticalState,site:string,character:string){const target=s.territories[site],buyer=s.governments.find(g=>g.members.includes(character));return !!target&&!!buyer&&s.treaties.some(t=>t.status==='active'&&t.kind==='embargo'&&t.from===target&&t.to===buyer.id);}
