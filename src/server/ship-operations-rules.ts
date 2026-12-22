import {randomInt,randomUUID,createHash} from 'node:crypto';
import type {Sheet,ShipStats} from '../shared/model.js';
import {skillBonus,type Skill} from '../shared/progression.js';
import {stations,stationLinks,shipUpgrades,type ShipOperations,type Station,type ShipCheck,type SpaceAction,type ShipUpgrade,type SpaceEvent,type Battle,type Expedition,type ExpeditionContribution} from '../shared/ship-operations.js';
import {timelineMatch,locationMatch} from './multiplayer-rules.js';
import type {Timeline} from '../shared/multiplayer.js';
import {GalaxyError} from './galaxy-rules.js';
export const DAY=86400000;
export const newOperations=():ShipOperations=>({positions:{},parts:0,upgrades:[],battle:null,event:null,lastScan:0,lastBattle:0,discoveries:[],log:[]});
export function log(s:ShipOperations,text:string){s.log=[...s.log,text].slice(-50);}
export function requireStation(s:ShipOperations,id:string,room:Station){if((s.positions[id]??'Crew quarters')!==room)throw new GalaxyError(409,'Move to '+room+' first');}
export function moveCrew(s:ShipOperations,id:string,to:Station){const from=s.positions[id]??'Crew quarters';if(!stations.includes(to)||!stationLinks[from].includes(to))throw new GalaxyError(400,'Move to an adjacent room');s.positions[id]=to;}
export function check(sheet:Sheet|undefined,skill:Skill,dc:number,extra=0,random=randomInt):ShipCheck{
 const legacy=sheet?.skills.find(s=>s.name.toLowerCase()===skill.toLowerCase())?.value??0;
 const bonus=Math.max(-5,Math.min(10,sheet?.progression?skillBonus(sheet.progression,skill):legacy))+extra;
 const die=random(1,21),total=die+bonus;return {die,bonus,total,dc,passed:total>=dc};
}
export function addParts(s:ShipOperations,n:number){s.parts=Math.min(1000,s.parts+n);}
export function install(s:ShipOperations,name:ShipUpgrade){
 if(!shipUpgrades.includes(name)||s.upgrades.includes(name))throw new GalaxyError(409,'Upgrade already installed or invalid');
 if(s.parts<3)throw new GalaxyError(409,'Three salvage parts required');s.parts-=3;s.upgrades.push(name);log(s,'Installed '+name);
}
export function repair(s:ShipOperations,stats:ShipStats){
 if(s.parts<1||stats.hull>=stats.maxHull)throw new GalaxyError(409,'Repair requires one salvage part and damaged hull');
 s.parts--;stats.hull=Math.min(stats.maxHull,stats.hull+Math.max(1,Math.ceil(stats.maxHull*(s.upgrades.includes('Repair drone')?.4:.25))));log(s,'Hull repaired to '+stats.hull+'/'+stats.maxHull);
}
export function spaceEvent(custom=false):SpaceEvent{
 const options=[
 {title:'Derelict courier',description:'Sensors detect an abandoned courier vessel drifting near the shipping lane.',options:['Recover salvage','Leave the vessel undisturbed'],reward:2},
 {title:'Distress beacon',description:'A damaged civilian relay requests assistance before its reserve power fails.',options:['Assist the relay','Continue the journey'],reward:1},
 {title:'Unmarked debris field',description:'A scattered field of old industrial equipment offers useful components.',options:['Recover components','Plot a safe bypass'],reward:2},
 {title:custom?'Unknown patrol':'Petrovski patrol',description:'A corporate security vessel challenges the crew near a frontier route.',options:['Engage patrol','Withdraw peacefully'],reward:0}
 ] as const;const e=options[randomInt(options.length)];return {...e,id:randomUUID(),options:[...e.options]};
}
export function startBattle(s:ShipOperations,stats:ShipStats,custom=false){
 if(s.battle?.status==='active'||stats.hull<1)throw new GalaxyError(409,'Cannot start space combat');
 const hull=Math.max(2,Math.ceil(stats.maxHull*.65));
 s.lastBattle=Date.now();
 s.battle={enemy:custom?'Hostile security cutter':'Petrovski security cutter',hull,maxHull:hull,round:1,used:[],evade:false,status:'active',log:['Hostile vessel detected. Crew stations ready.']};
}
const record=(b:Battle,text:string)=>{b.log=[...b.log,text].slice(-60);};
export const actionStations:Record<SpaceAction,Station>={fire:'Weapons',evade:'Bridge',restore:'Engineering',retreat:'Bridge'};
export function battleAction(s:ShipOperations,stats:ShipStats,action:SpaceAction,sheet:Sheet,random=randomInt){
 const b=s.battle;if(!b||b.status!=='active')throw new GalaxyError(409,'No active space combat');
 if(b.used.includes(action)||(['evade','retreat'].includes(action)&&b.used.some(a=>a==='evade'||a==='retreat')))throw new GalaxyError(409,'Station already acted this round');
 b.used.push(action);const skill=action==='fire'?'Marksmanship':action==='restore'?'Engineering':'Piloting';
 const roll=check(sheet,skill,action==='retreat'?14:12,action==='fire'&&s.upgrades.includes('Targeting array')?2:0,random);
 record(b,action+' · d20 '+roll.die+' + '+roll.bonus+' = '+roll.total+' vs '+roll.dc);
 if(roll.passed){
  if(action==='fire'){const damage=Math.max(1,Math.ceil(stats.maxHull/7))*random(1,5);b.hull=Math.max(0,b.hull-damage);record(b,'Enemy hull −'+damage);if(!b.hull){b.status='victory';addParts(s,3);record(b,'Victory · recovered 3 salvage parts');}}
  else if(action==='evade')b.evade=true;
  else if(action==='restore'){stats.shield=Math.min(stats.maxShield,stats.shield+Math.max(1,Math.ceil(stats.maxShield/3)));record(b,'Shields restored to '+stats.shield);}
  else{b.status='retreated';record(b,'Crew escaped the encounter.');}
 }
 return roll;
}
export function enemyRound(s:ShipOperations,stats:ShipStats,random=randomInt){
 const b=s.battle;if(!b||b.status!=='active'||!b.used.length)throw new GalaxyError(409,'At least one crew action is required');
 const roll=random(1,21),dc=10+(b.evade?4:0)+(s.upgrades.includes('Reinforced plating')?2:0);
 if(roll>=dc){const damage=Math.max(1,Math.ceil(stats.maxHull/10))*random(1,5),absorbed=Math.min(stats.shield,damage);stats.shield-=absorbed;stats.hull=Math.max(0,stats.hull-(damage-absorbed));record(b,'Enemy d20 '+roll+' vs '+dc+' · '+damage+' damage ('+absorbed+' shield)');}
 else record(b,'Enemy d20 '+roll+' vs '+dc+' · miss');
 if(!stats.hull){b.status='defeat';record(b,'Ship disabled; crew survives. Repairs needed.');}else if(b.round>=20){b.status='retreated';record(b,'Enemy disengages after 20 rounds.');}else{b.round++;b.used=[];b.evade=false;}
}
export function discovery(shipId:string,now:number,origin:{x:number;y:number}){
 const seed=createHash('sha256').update(shipId+':'+Math.floor(now/DAY)).digest();
 const names=['Orvelis','Tavren','Heliox','Virell','Nymora','Selkaryn','Drevan','Kestara'];
 const name=names[seed[0]%names.length]+' '+seed.subarray(1,4).toString('hex').toUpperCase();
 const clamp=(n:number)=>Math.max(0,Math.min(1000,n));
 const x=clamp(origin.x+(seed[4]%121)-60),y=clamp(origin.y+(seed[5]%121)-60);
 return {name,x,y,description:'Uncharted frontier world discovered by a crew sensor survey. Initial readings indicate '+['mineral deposits','a dense atmosphere','ancient geological formations','an icy ocean'][seed[6]%4]+'.'};
}

export function expeditionAvailable(a:Timeline,b:Timeline,agreed:Timeline|null,scheduled:number|null,now:number){
 return timelineMatch(a,b)&&locationMatch(a,b)&&(!agreed||(timelineMatch(a,agreed)&&locationMatch(a,agreed)))&&(!scheduled||now>=scheduled);
}
export function contributeExpedition(e:Expedition,slot:'a'|'b',contribution:ExpeditionContribution,now:number){
 if(e.finished!==null||e.contributions[slot])throw new GalaxyError(409,'Campaign already contributed or expedition finished');
 e.contributions[slot]=contribution;
 if(e.contributions.a&&e.contributions.b){
  e.finished=now;const successes=Object.values(e.contributions).filter(c=>c.check.passed).length;
  e.outcome=successes===2?'Both crews triangulated an uncharted signal and secured a shared frontier survey.':successes===1?'The crews recovered partial coordinates and shared a promising lead.':'The crews returned safely; the signal could not be resolved.';
 }
}

export function crewCanControl(userId:string,gm:boolean,crew:{owner_id:string|null;status:string}){
 return crew.status==='active'&&(crew.owner_id===userId||(gm&&crew.owner_id===null));
}

export function canBridgePilot(state:ShipOperations,userId:string,crew:{id:string;owner_id:string|null;status:string;sheet:Sheet}[]){
 return state.battle?.status!=='active'&&crew.some(c=>crewCanControl(userId,false,c)&&c.sheet.health>0&&state.positions[c.id]==='Bridge');
}
