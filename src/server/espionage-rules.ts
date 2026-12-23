import {randomInt,randomUUID} from 'node:crypto';
import {z} from 'zod';
import {covertKinds,covertCosts,freshEspionage,type Agency,type EspionageView,type CovertOperation} from '../shared/espionage.js';
import {relationKey,type Government,type PoliticalState} from '../shared/politics.js';
import {activeWar} from '../shared/warfare.js';
import {canGovern,dayAt,government,needPolitics,type PoliticalContext} from './politics-rules.js';
const uuid=z.string().uuid().transform(v=>v.toLowerCase()),revision=z.number().int().min(0).max(2147483647),str=(max:number)=>z.string().trim().min(1).max(max);
const common={revision,governmentId:uuid};
export const espionageAction=z.discriminatedUnion('action',[
 z.object({...common,action:z.literal('upgrade')}).strict(),
 z.object({...common,action:z.literal('counter')}).strict(),
 z.object({...common,action:z.literal('recruit'),agentId:uuid}).strict(),
 z.object({...common,action:z.literal('dismiss'),agentId:uuid}).strict(),
 z.object({...common,action:z.literal('mission'),agentId:uuid,targetId:uuid,kind:z.enum(covertKinds)}).strict(),
 z.object({...common,action:z.literal('sweep')}).strict(),
 z.object({...common,action:z.literal('backchannel'),targetId:uuid,message:str(600)}).strict(),
 z.object({...common,action:z.literal('respond'),channelId:uuid,accept:z.boolean()}).strict(),
 z.object({...common,action:z.literal('withdraw'),channelId:uuid}).strict(),
 z.object({...common,action:z.literal('document'),title:str(100),body:str(3000)}).strict(),
 z.object({...common,action:z.literal('share'),documentId:uuid,targetId:uuid,share:z.boolean()}).strict(),
 z.object({...common,action:z.literal('deleteDocument'),documentId:uuid}).strict()
]);
export type EspionageAction=z.infer<typeof espionageAction>;
function agencyFor(s:PoliticalState,id:string){return s.espionage?.agencies.find(a=>a.governmentId===id);}
function agency(s:PoliticalState,id:string):Agency{const a=agencyFor(s,id);needPolitics(a,'Establish an intelligence agency first');return a;}
function pay(g:Government,cost:number){needPolitics(g.treasury>=cost,'Insufficient government treasury');g.treasury-=cost;}
function shift(s:PoliticalState,a:string,b:string,by:number){const k=relationKey(a,b);s.relations[k]=Math.max(-100,Math.min(100,(s.relations[k]??0)+by));}
function expose(s:PoliticalState,o:CovertOperation,day:string){if(o.exposed)return;o.exposed=true;o.exposedDay=day;shift(s,o.from,o.to,-10);}
function target(s:PoliticalState,g:Government,id:string){needPolitics(id!==g.id,'Choose another government');return government(s,id);}
export function eligibleAgents(g:Government,c:PoliticalContext){return c.characters.filter(x=>x.active&&g.members.includes(x.id)&&(c.gm||x.ownerId===c.userId));}
function canRead(g:Government,c:PoliticalContext){return canGovern(g,{...c,paused:false})||!!(c.player&&c.characters.some(x=>x.active&&x.id===g.leader&&x.ownerId===c.userId));}
export function espionageView(p:PoliticalState,c:PoliticalContext,revision:number):EspionageView{
 needPolitics(c.gm||c.player,'Insufficient permissions',403);
 const s=p.espionage??freshEspionage(),read=new Set(p.governments.filter(g=>canRead(g,c)).map(g=>g.id));
 return {revision,day:dayAt(c.now),gm:c.gm,paused:c.paused||!c.gm&&!c.automatic,governments:p.governments.map(g=>({id:g.id,name:g.name,treasury:g.treasury,canGovern:canGovern(g,c),canRead:read.has(g.id),eligibleAgents:canGovern(g,c)?eligibleAgents(g,c).map(({id,name})=>({id,name})):[]})),agencies:s.agencies.filter(a=>read.has(a.governmentId)),operations:s.operations.filter(o=>read.has(o.from)),exposures:s.operations.filter(o=>o.exposed&&read.has(o.to)).map(({id,from,to,kind,agentId,day,exposedDay})=>({id,from,to,kind,agentId,agentName:c.characters.find(x=>x.id===agentId)?.name??"Unknown",day,exposedDay:exposedDay!})),sweeps:s.sweeps.filter(x=>read.has(x.governmentId)),channels:s.channels.filter(x=>read.has(x.from)||read.has(x.to)),documents:s.documents.filter(x=>read.has(x.governmentId)||x.sharedWith.some(id=>read.has(id))).map(x=>({...x,sharedWith:read.has(x.governmentId)?x.sharedWith:x.sharedWith.filter(id=>read.has(id))})),wars:(p.warfare?.wars??[]).filter(w=>w.status==='active').map(({attacker,defender})=>({attacker,defender}))};
}
export function applyEspionage(previous:PoliticalState,a:EspionageAction,c:PoliticalContext,roll=()=>randomInt(1,21)):PoliticalState{
 needPolitics(!c.paused&&(c.gm||c.player&&c.automatic),'Intelligence management not permitted',403);
 // Authorize government before reading any confidential object.
 const s=structuredClone(previous),g=government(s,a.governmentId);needPolitics(canGovern(g,c),'Government management not permitted',403);
 const e=s.espionage??=freshEspionage(),day=dayAt(c.now);
 const d20=()=>{const n=roll();needPolitics(Number.isInteger(n)&&n>=1&&n<=20,'Invalid dice result');return n;};
 switch(a.action){
 case 'upgrade':{let ag=agencyFor(s,g.id);const level=(ag?.level??0)+1;needPolitics(level<=3,'Agency maximum level reached');pay(g,100*level);if(ag)ag.level=level;else e.agencies.push({governmentId:g.id,level,counter:0,agents:[],lastMission:null,lastSweep:null});break;}
 case 'counter':{const ag=agency(s,g.id);needPolitics(ag.counter<3,'Counter-intelligence maximum level reached');pay(g,75*(ag.counter+1));ag.counter++;break;}
 case 'recruit':{const ag=agency(s,g.id);needPolitics(eligibleAgents(g,c).some(x=>x.id===a.agentId),'Choose an eligible active government character',403);needPolitics(!ag.agents.includes(a.agentId),'Agent already recruited');needPolitics(ag.agents.length<12,'Agent limit reached');pay(g,50);ag.agents.push(a.agentId);break;}
 case 'dismiss':{const ag=agency(s,g.id);needPolitics(ag.agents.includes(a.agentId),'Agent unavailable');ag.agents=ag.agents.filter(id=>id!==a.agentId);break;}
 case 'mission':{const ag=agency(s,g.id),enemy=target(s,g,a.targetId);needPolitics(ag.agents.includes(a.agentId)&&eligibleAgents(g,c).some(x=>x.id===a.agentId),'Active recruited agent required',403);needPolitics(ag.lastMission!==day&&!e.operations.some(o=>o.day===day&&o.agentId===a.agentId),'Daily covert operation limit reached');needPolitics(a.kind!=='sabotage'||activeWar(s,g.id,enemy.id),'Sabotage requires an active war');if(e.operations.length>=1000)e.operations=e.operations.filter(o=>c.now-Date.parse(o.day+'T00:00:00Z')<7*86400000).concat(e.operations.filter(o=>c.now-Date.parse(o.day+'T00:00:00Z')>=7*86400000).slice(0,800));
  pay(g,covertCosts[a.kind]);const defense=agencyFor(s,enemy.id)?.counter??0,rolled=d20(),difficulty=12+2*defense,success=rolled+ag.level>=difficulty,det=d20();
  const o:CovertOperation={id:randomUUID(),from:g.id,to:enemy.id,agentId:a.agentId,kind:a.kind,day,level:ag.level,roll:rolled,difficulty,detectionRoll:det,success,exposed:false};
  if(success){if(a.kind==='recon')o.report={stability:enemy.stability,treasury:enemy.treasury,territories:Object.entries(s.territories).filter(([id,gid])=>gid===enemy.id&&c.sites.has(id)).length,fleets:Object.values(s.fleetAssignments).filter(id=>id===enemy.id).length,counter:defense};if(a.kind==='sabotage')enemy.stability=Math.max(0,enemy.stability-3);if(a.kind==='influence')shift(s,g.id,enemy.id,5);}
  if(det+2*defense>=rolled+ag.level)expose(s,o,day);
  e.operations.unshift(o);ag.lastMission=day;break;}
 case 'sweep':{const ag=agency(s,g.id);needPolitics(ag.counter>0,'Counter-intelligence level required');needPolitics(ag.lastSweep!==day,'Daily sweep already used');e.sweeps=e.sweeps.slice(0,999);pay(g,40);ag.lastSweep=day;const rolled=d20(),o=e.operations.filter(o=>o.to===g.id&&!o.exposed&&c.now-Date.parse(o.day+'T00:00:00Z')<7*86400000).at(-1);const found=o&&rolled+2*ag.counter>=14+o.level;if(found)expose(s,o,day);e.sweeps.unshift({id:randomUUID(),governmentId:g.id,day,roll:rolled,...(found?{exposedId:o.id}:{})});break;}
 case 'backchannel':{agency(s,g.id);const enemy=target(s,g,a.targetId);if(e.channels.length>=200){const i=e.channels.map(x=>x.status!=='offered').lastIndexOf(true);if(i>=0)e.channels.splice(i,1);}needPolitics(e.channels.length<200,'Backchannel history limit reached');needPolitics(!e.channels.some(x=>x.day===day&&relationKey(x.from,x.to)===relationKey(g.id,enemy.id)),'Daily backchannel limit reached');needPolitics(!e.channels.some(x=>x.from===g.id&&x.to===enemy.id&&x.status==='offered'),'Pending backchannel already exists');e.channels.unshift({id:randomUUID(),from:g.id,to:enemy.id,message:a.message,day,status:'offered'});break;}
 case 'respond':{const b=e.channels.find(x=>x.id===a.channelId&&x.to===g.id&&x.status==='offered');needPolitics(b,'Backchannel unavailable',404);b.status=a.accept?'accepted':'rejected';if(a.accept)shift(s,b.from,b.to,5);break;}
 case 'withdraw':{const b=e.channels.find(x=>x.id===a.channelId&&x.from===g.id&&x.status==='offered');needPolitics(b,'Backchannel unavailable',404);b.status='withdrawn';break;}
 case 'document':{agency(s,g.id);needPolitics(e.documents.length<200,'Document limit reached');e.documents.unshift({id:randomUUID(),governmentId:g.id,title:a.title,body:a.body,day,sharedWith:[]});break;}
 case 'share':{const d=e.documents.find(x=>x.id===a.documentId&&x.governmentId===g.id);needPolitics(d,'Document unavailable',404);target(s,g,a.targetId);d.sharedWith=a.share?[...new Set([...d.sharedWith,a.targetId])]:d.sharedWith.filter(id=>id!==a.targetId);break;}
 case 'deleteDocument':{needPolitics(e.documents.some(x=>x.id===a.documentId&&x.governmentId===g.id),'Document unavailable',404);e.documents=e.documents.filter(x=>x.id!==a.documentId);break;}
 }
 return s;
}
