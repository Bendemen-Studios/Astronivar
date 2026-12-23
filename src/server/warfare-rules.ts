import {z} from 'zod';
import {randomUUID,randomInt} from 'node:crypto';
import type {PoliticalState} from '../shared/politics.js';
import {relationKey} from '../shared/politics.js';
import {freshWarfare,activeWar,type War,type WarfareState,type WarOperation} from '../shared/warfare.js';
import {canGovern,dayAt,government,needPolitics,logPolitics,type PoliticalContext} from './politics-rules.js';
import {nextBalance} from './asset-rules.js';
import {readyFleet,type OperationalShip} from './fleet-rules.js';
const uuid=z.string().uuid().transform(x=>x.toLowerCase()),revision=z.number().int().min(0).max(2147483647);
export const warAction=z.discriminatedUnion('action',[
 z.object({action:z.literal('declare'),revision,governmentId:uuid,targetId:uuid,name:z.string().trim().min(1).max(100)}).strict(),
 z.object({action:z.literal('fortify'),revision,governmentId:uuid,siteId:uuid}).strict(),
 z.object({action:z.literal('blockade'),revision,warId:uuid,governmentId:uuid,siteId:uuid,fleetId:uuid}).strict(),
 z.object({action:z.literal('attack'),revision,warId:uuid,governmentId:uuid,siteId:uuid,fleetId:uuid}).strict(),
 z.object({action:z.literal('resolve'),revision,operationId:uuid,defenderFleetId:uuid.nullable()}).strict(),
 z.object({action:z.literal('cancel'),revision,operationId:uuid}).strict(),
 z.object({action:z.literal('peaceOffer'),revision,warId:uuid,governmentId:uuid}).strict(),
 z.object({action:z.literal('peaceResponse'),revision,warId:uuid,governmentId:uuid,accept:z.boolean()}).strict(),
 z.object({action:z.literal('surrender'),revision,warId:uuid,governmentId:uuid}).strict()
]);
export type WarAction=z.infer<typeof warAction>;
export type WarFleet={id:string;name:string;commanderId:string;governmentId:string;commandable:boolean;ownerUser:string|null;ships:OperationalShip[]};
export type WarContext=PoliticalContext&{warFleets:WarFleet[]};
export function warReady(f:WarFleet,site:string){try{return readyFleet(f.ships,f.commanderId)===site&&f.ships.every(s=>s.stats.fuel>=1);}catch{return false;}}
function war(s:WarfareState,id:string){const w=s.wars.find(x=>x.id===id);needPolitics(w&&w.status==='active','Active war not found',404);return w;}
function rival(w:War,id:string){needPolitics(w.attacker===id||w.defender===id,'Government is not a party to the war',403);return w.attacker===id?w.defender:w.attacker;}
function control(p:PoliticalState,c:WarContext,id:string){const g=government(p,id);needPolitics(canGovern(g,c),'Government management not permitted',403);return g;}
function event(p:PoliticalState,s:WarfareState,c:WarContext,text:string){s.events=[{day:dayAt(c.now),text},...s.events].slice(0,200);logPolitics(p,text,c.now);}
function fleet(c:WarContext,id:string,g:string,site:string){const f=c.warFleets.find(x=>x.id===id&&x.governmentId===g);needPolitics(f&&warReady(f,site),'Fleet unavailable or not ready at this location',409);return f;}
function unused(s:WarfareState,f:WarFleet){needPolitics(f.ships.every(x=>!s.usedShips.includes(x.id)),'A vessel already performed a warfare operation today');}
function use(s:WarfareState,f:WarFleet){unused(s,f);s.usedShips.push(...f.ships.map(x=>x.id));}
export const fleetPower=(f:WarFleet)=>f.ships.reduce((n,x)=>n+2+Math.min(3,Math.floor(x.stats.hull/5))+Math.min(2,Math.floor(x.stats.shield/5)),0);
export function warDamage(f:WarFleet,damage:number){return f.ships.map(x=>{const shield=Math.max(0,x.stats.shield-damage),hull=Math.max(0,x.stats.hull-Math.max(0,damage-x.stats.shield));return {id:x.id,stats:{...x.stats,shield,hull,fuel:x.stats.fuel-1},status:hull===0?'damaged':x.status};});}
function end(p:PoliticalState,s:WarfareState,w:War,c:WarContext,status:War['status'],by?:string){w.status=status;w.ended=dayAt(c.now);w.peaceOffer=undefined;w.surrenderedBy=by;s.blockades=s.blockades.filter(x=>x.warId!==w.id);s.operations.filter(x=>x.warId===w.id&&x.status==='pending').forEach(x=>x.status='cancelled');p.relations[relationKey(w.attacker,w.defender)]=Math.max(-25,p.relations[relationKey(w.attacker,w.defender)]??0);if(p.treaties.length<200&&!p.treaties.some(t=>t.kind==='peace'&&t.status==='active'&&relationKey(t.from,t.to)===relationKey(w.attacker,w.defender)))p.treaties.push({id:randomUUID(),from:w.attacker,to:w.defender,kind:'peace',status:'active',day:dayAt(c.now)});event(p,s,c,w.name+' ended: '+status);}
export function applyWarfare(previous:PoliticalState,a:WarAction,c:WarContext,roll=()=>randomInt(1,21)){
 needPolitics(!c.paused&&(c.gm||c.automatic&&c.player),'Warfare permission required',403);
 const p=structuredClone(previous),s=p.warfare??(p.warfare=freshWarfare()),day=dayAt(c.now);let changes:ReturnType<typeof warDamage>=[];
 if(s.usageDay!==day){s.usageDay=day;s.usedShips=[];}s.blockades=s.blockades.filter(x=>x.day===day);s.operations.filter(x=>x.status==='pending'&&x.day!==day).forEach(x=>x.status='cancelled');
 switch(a.action){
 case 'declare':{const g=control(p,c,a.governmentId),target=government(p,a.targetId);needPolitics(g.id!==target.id&&!activeWar(p,g.id,target.id),'War already exists or invalid target');needPolitics(s.wars.length<100,'War history limit');needPolitics(!p.treaties.some(t=>t.status==='active'&&['peace','alliance','neutrality'].includes(t.kind)&&relationKey(t.from,t.to)===relationKey(g.id,target.id)),'End active peace, neutrality or alliance first');s.wars.push({id:randomUUID(),attacker:g.id,defender:target.id,name:a.name,status:'active',started:day,victories:{}});p.relations[relationKey(g.id,target.id)]=-100;event(p,s,c,g.name+' declared war on '+target.name);break;}
 case 'fortify':{const g=control(p,c,a.governmentId);needPolitics(c.sites.has(a.siteId)&&p.territories[a.siteId]===g.id,'Only controlled visible territories can be fortified');const n=(s.fortifications[a.siteId]??0)+1;needPolitics(n<=3,'Fortification maximum level 3');g.treasury=nextBalance(g.treasury,-150*n);s.fortifications[a.siteId]=n;event(p,s,c,g.name+' upgraded a territory defense to '+n);break;}
 case 'blockade':case 'attack':{const w=war(s,a.warId),g=control(p,c,a.governmentId),other=rival(w,g.id);needPolitics(c.sites.has(a.siteId)&&p.territories[a.siteId]===other,'Target must be a visible enemy territory');const f=fleet(c,a.fleetId,g.id,a.siteId);needPolitics(f.commandable,'Fleet ownership or GM authority required',403);unused(s,f);if(a.action==='blockade'){needPolitics(!s.blockades.some(x=>x.siteId===a.siteId),'Site already blockaded today');use(s,f);changes=warDamage(f,0);s.blockades.push({warId:w.id,governmentId:g.id,siteId:a.siteId,fleetId:f.id,day});event(p,s,c,g.name+' imposed a temporary market blockade');}else{needPolitics(s.operations.length<300,'Operations history limit');needPolitics(!s.operations.some(x=>x.warId===w.id&&x.status==='pending'),'Resolve or cancel the pending operation first');s.operations.push({id:randomUUID(),warId:w.id,attacker:g.id,defender:other,siteId:a.siteId,fleetId:f.id,shipIds:f.ships.map(x=>x.id).sort(),authorizedBy:c.gm?null:c.userId,day,status:'pending'});event(p,s,c,g.name+' proposed a territorial assault');}break;}
 case 'resolve':{const op=s.operations.find(x=>x.id===a.operationId);needPolitics(op&&op.status==='pending','Pending assault not found',404);const w=war(s,op.warId);const g=government(p,op.attacker),d=government(p,op.defender);needPolitics(c.sites.has(op.siteId)&&p.territories[op.siteId]===d.id,'Target changed; cancel operation');const f=fleet(c,op.fleetId,g.id,op.siteId);needPolitics(JSON.stringify(f.ships.map(x=>x.id).sort())===JSON.stringify(op.shipIds),'Fleet roster changed; cancel operation');needPolitics(!op.authorizedBy||f.ownerUser===op.authorizedBy&&c.eligibleUsers.has(op.authorizedBy)&&c.characters.some(x=>x.id===g.leader&&x.active&&x.ownerId===op.authorizedBy),'Attacker authority changed; cancel operation');unused(s,f);
 const options=c.warFleets.filter(x=>x.governmentId===d.id&&warReady(x,op.siteId)&&x.ships.every(v=>!s.usedShips.includes(v.id)));
 const df=a.defenderFleetId?options.find(x=>x.id===a.defenderFleetId):undefined;
 needPolitics(a.defenderFleetId?!!df:options.length===0,'Choose an available defending fleet');
 needPolitics(c.gm||canGovern(d,c)&&!!df&&df.commandable||!df&&canGovern(g,c)&&f.commandable,'Defending fleet owner or GM must resolve contested assault',403);
 needPolitics(Object.values(p.territories).filter(id=>id===g.id).length<20,'Attacker territory limit reached');
 const attackRoll=roll(),defenseRoll=roll(),attackPower=fleetPower(f),fortification=s.fortifications[op.siteId]??0,defensePower=(df?fleetPower(df):2)+fortification*3;
 const won=attackRoll+attackPower>defenseRoll+defensePower;use(s,f);changes=warDamage(f,won?1:2);if(df){use(s,df);changes.push(...warDamage(df,won?2:1));op.defenderFleetId=df.id;}
 op.result={attackRoll,defenseRoll,attackPower,defensePower,fortification};op.status=won?'captured':'repelled';w.victories[won?g.id:d.id]=(w.victories[won?g.id:d.id]??0)+1;
 if(won){p.territories[op.siteId]=g.id;delete s.fortifications[op.siteId];s.blockades=s.blockades.filter(x=>x.siteId!==op.siteId);d.stability=Math.max(0,d.stability-5);g.stability=Math.min(100,g.stability+2);}
 event(p,s,c,w.name+': assault '+op.status);break;}
 case 'cancel':{const op=s.operations.find(x=>x.id===a.operationId);needPolitics(op&&op.status==='pending','Pending assault not found',404);needPolitics(c.gm||canGovern(government(p,op.attacker),c)||canGovern(government(p,op.defender),c),'Not permitted',403);op.status='cancelled';event(p,s,c,'Territorial assault cancelled');break;}
 case 'peaceOffer':{const w=war(s,a.warId);control(p,c,a.governmentId);rival(w,a.governmentId);needPolitics(!w.peaceOffer,'Peace offer already pending');w.peaceOffer=a.governmentId;event(p,s,c,'Peace offered in '+w.name);break;}
 case 'peaceResponse':{const w=war(s,a.warId);control(p,c,a.governmentId);needPolitics(w.peaceOffer===rival(w,a.governmentId),'No opposing peace offer');if(a.accept)end(p,s,w,c,'peace');else{delete w.peaceOffer;event(p,s,c,'Peace offer rejected in '+w.name);}break;}
 case 'surrender':{const w=war(s,a.warId);control(p,c,a.governmentId);rival(w,a.governmentId);end(p,s,w,c,'surrendered',a.governmentId);break;}
 }
 return {state:p,changes};
}
export function activeBlockade(p:PoliticalState,site:string,character:string,day:string){const g=p.governments.find(x=>x.members.includes(character));if(!g)return undefined;return p.warfare?.blockades.find(b=>b.day===day&&b.siteId===site&&p.territories[site]===g.id&&activeWar(p,g.id,b.governmentId)&&p.fleetAssignments[b.fleetId]===b.governmentId);}
