import {randomInt} from 'node:crypto';
import {z} from 'zod';
import {createHash} from 'node:crypto';
import {missionStatuses,teams,type BattleState,type BattleToken,type Cell,type StoryEntry,type Encounter} from '../shared/story.js';
const str=(n:number)=>z.string().trim().max(n);
const int=(min:number,max:number)=>z.number().int().min(min).max(max);
const uuid=z.string().uuid();
export const revision=z.number().int().min(1).max(2147483647);
export const storyKind=z.enum(['missions','factions','npcs']);
export const storySchema=z.object({name:str(120).min(1),description:str(6000),gmNotes:str(6000),visible:z.boolean(),status:z.enum(missionStatuses),objectives:z.array(z.object({text:str(250).min(1),done:z.boolean()}).strict()).max(30),reward:str(250),reputation:int(-100,100),location:str(120),affiliation:str(120),condition:str(80)}).strict();
export const reportSchema=z.object({summary:str(10000),gmNotes:str(10000),published:z.boolean(),revision:int(0,2147483647)}).strict();
export const cellSchema=z.object({x:int(0,29),y:int(0,29)}).strict();
export const tokenSchema=z.object({name:str(100).min(1),team:z.enum(teams),characterId:uuid.nullable(),initiative:int(-1000,1000),hp:int(0,100000),maxHp:int(1,100000),move:int(0,30),x:int(0,29),y:int(0,29),hidden:z.boolean(),defense:int(1,40).optional(),attackBonus:int(-10,30).optional(),damageDie:z.union([z.literal(4),z.literal(6),z.literal(8),z.literal(10),z.literal(12)]).optional(),attackRange:int(1,12).optional()}).strict().refine(x=>x.hp<=x.maxHp,{message:'HP exceeds maximum'});
export const encounterSchema=z.object({name:str(120).min(1),width:int(5,30),height:int(5,30)}).strict();
export const battleAction=z.discriminatedUnion('action',[
 z.object({action:z.literal('add'),revision,token:tokenSchema}).strict(),
 z.object({action:z.literal('edit'),revision,id:uuid,token:tokenSchema}).strict(),
 z.object({action:z.literal('remove'),revision,id:uuid}).strict(),
 z.object({action:z.literal('move'),revision,id:uuid,to:cellSchema}).strict(),
 z.object({action:z.literal('terrain'),revision,cell:cellSchema,blocked:z.boolean()}).strict(),
 z.object({action:z.literal('attack'),revision,id:uuid,targetId:uuid}).strict(),
 z.object({action:z.literal('initiative'),revision}).strict(),
 z.object({action:z.literal('auto-turn'),revision}).strict(),
 z.object({action:z.literal('advance'),revision}).strict(),
 z.object({action:z.literal('reset'),revision}).strict(),
 z.object({action:z.literal('declare'),revision,id:uuid,text:str(300).min(1)}).strict(),
 z.object({action:z.literal('end'),revision}).strict()
]);
export const catalogEntrySchema=z.object({kind:z.enum(['ship','vehicle','item']),name:str(100).min(1),category:str(60).min(1),model:str(100).default(''),source:str(500).refine(v=>{if(!v)return true;try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}},{message:'Source must be an HTTPS URL'}).default('')}).strict();
export const importSchema=z.object({entries:z.array(catalogEntrySchema).min(1).max(100)}).strict();
export const catalogKey=(e:{kind:string;name:string;model:string})=>createHash('sha256').update([e.kind,e.name,e.model].map(s=>s.trim().normalize('NFKC').toLowerCase()).join('\0')).digest('hex');
export const sortedTokens=(tokens:BattleToken[])=>[...tokens].sort((a,b)=>b.initiative-a.initiative||a.id.localeCompare(b.id));
export const sameCell=(a:Cell,b:Cell)=>a.x===b.x&&a.y===b.y;
export const inGrid=(s:BattleState,c:Cell)=>c.x>=0&&c.y>=0&&c.x<s.width&&c.y<s.height;
export function freeCell(s:BattleState,c:Cell,except?:string){return inGrid(s,c)&&!s.blocked.some(x=>sameCell(x,c))&&!s.tokens.some(t=>t.id!==except&&sameCell(t,c));}
export function moveDistance(s:BattleState,token:BattleToken,destination:Cell):number|null{
 if(!freeCell(s,destination,token.id))return null;
 const queue=[{x:token.x,y:token.y,d:0}],seen=new Set([token.x+','+token.y]);
 for(let i=0;i<queue.length;i++){const c=queue[i];if(sameCell(c,destination))return c.d;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const n={x:c.x+dx,y:c.y+dy,d:c.d+1},key=n.x+','+n.y;if(!seen.has(key)&&freeCell(s,n,token.id)){seen.add(key);queue.push(n);}}}
 return null;
}
export function advanceTurn(s:BattleState){
 s.attacked=false;
 const order=sortedTokens(s.tokens);
 if(!order.some(t=>t.hp>0)){s.turnId=null;s.movesLeft=0;return;}
 const index=order.findIndex(t=>t.id===s.turnId);
 for(let step=1;step<=order.length;step++){
  const raw=index+step,next=raw%order.length,token=order[next];
  if(token.hp<=0)continue;
  if(index>=0&&raw>=order.length)s.round++;
  s.turnId=token.id;s.movesLeft=token.move;return;
 }
}
export function publicStory(e:StoryEntry):StoryEntry{return {...e,gmNotes:''};}
export function projectEncounter(e:Encounter,gm:boolean,owned:Set<string>,table=false):Encounter{
 const tokens=e.tokens.filter(t=>gm||!t.hidden).map(t=>({...t,characterId:gm||(!table&&!!t.characterId&&owned.has(t.characterId))?t.characterId:null,canControl:!table&&(gm||!!t.characterId&&owned.has(t.characterId))}));
 return {...e,actions:(e.actions||[]).filter(a=>gm||!a.hidden),tokens:sortedTokens(tokens),turnId:tokens.some(t=>t.id===e.turnId)?e.turnId:null,movesLeft:tokens.some(t=>t.id===e.turnId)?e.movesLeft:0};
}

export function attackResult(s:BattleState,actor:BattleToken,target:BattleToken,roll=(sides:number)=>randomInt(1,sides+1)){
 if(s.turnId!==actor.id||s.attacked||actor.hp<=0||target.hp<=0||actor.id===target.id)throw new Error('Attack unavailable');
 const dx=target.x-actor.x,dy=target.y-actor.y,steps=Math.max(Math.abs(dx),Math.abs(dy));
 if(Math.abs(dx)+Math.abs(dy)>(actor.attackRange??6))throw new Error('Target out of range');
 for(let i=1;i<steps;i++){const c={x:Math.round(actor.x+dx*i/steps),y:Math.round(actor.y+dy*i/steps)};if(s.blocked.some(w=>sameCell(w,c)))throw new Error('Line of sight blocked');}
 const face=roll(20),total=face+(actor.attackBonus??2),hit=face===20||(face!==1&&total>=(target.defense??12));
 const damage=hit?roll(actor.damageDie??6)+(face===20?roll(actor.damageDie??6):0):0;
 return {face,total,hit,damage,remaining:Math.max(0,target.hp-damage)};
}
