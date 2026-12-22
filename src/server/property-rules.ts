import {z} from 'zod';
import {AssetError,nextBalance,storeRef} from './asset-rules.js';
import {holdingKinds,holdings,upkeep,upgradeCost,type HoldingKind,type HoldingState} from '../shared/property.js';
export const createHolding=z.object({id:z.string().uuid(),name:z.string().trim().min(1).max(120),kind:z.enum(holdingKinds),site:z.string().uuid(),owner:storeRef}).strict();
const rev=z.number().int().min(1);
export const holdingAction=z.discriminatedUnion('action',[
 z.object({action:z.literal('staff'),revision:rev,workers:z.number().int().min(0).max(25)}).strict(),
 z.object({action:z.literal('upgrade'),revision:rev}).strict(),
 z.object({action:z.literal('maintain'),revision:rev}).strict(),
 z.object({action:z.literal('cycle'),revision:rev}).strict(),
 z.object({action:z.literal('sell'),revision:rev,quantity:z.number().int().min(1).max(40)}).strict(),
 z.object({action:z.literal('automation'),revision:rev,enabled:z.boolean()}).strict(),
 z.object({action:z.literal('liquidate'),revision:rev}).strict()
]);
export type HoldingAction=z.infer<typeof holdingAction>;
export const freshHolding=():HoldingState=>({level:1,workers:0,condition:100,stock:0,population:0,lastCycle:null,saleDay:null,sold:0,log:[]});
export const dayAt=(now=Date.now())=>new Date(now).toISOString().slice(0,10);
export const nextDay=(day:string)=>Date.parse(day+'T00:00:00Z')+86400000;
export function need(ok:unknown,message:string,status=409):asserts ok {if(!ok)throw new AssetError(status,message);}
export function canManageHolding(gm:boolean,player:boolean,automatic:boolean,paused:boolean,owns:boolean){return !paused&&(gm||(automatic&&player&&owns));}
export function validSite(kind:HoldingKind,site:string){return (holdings[kind].sites as readonly string[]).includes(site);}
export function applyHolding(kind:HoldingKind,previous:HoldingState,a:HoldingAction,balance:number,day:string){
 const s=structuredClone(previous),spec=holdings[kind];let delta=0,archived=false,message:string=a.action;
 switch(a.action){
 case 'staff':need(a.workers<=s.level*5,'Staff capacity exceeded');delta=-100*Math.max(0,a.workers-s.workers);s.workers=a.workers;message='Staff set to '+a.workers;break;
 case 'upgrade':need(s.level<5,'Maximum level reached');delta=-upgradeCost(kind,s.level);s.level++;message='Upgraded to level '+s.level;break;
 case 'maintain':need(s.condition<100,'Already fully maintained');delta=-20*(100-s.condition);s.condition=100;message='Restored condition';break;
 case 'cycle': {
  need(s.lastCycle!==day,'Daily cycle already completed');s.lastCycle=day;
  if(s.condition===0){message='Halted: repairs required';break;}
  if(balance<upkeep(s)){s.condition=Math.max(0,s.condition-10);message='Unfunded upkeep; no production';break;}
  delta=s.workers*spec.income-upkeep(s);s.condition=Math.max(0,s.condition-1);
  s.stock=Math.min(1000,s.stock+Math.floor(s.workers/2));s.population=Math.min(spec.population*s.level,s.population+2*s.workers);
  message='Daily operations: '+delta+' net credits';break;
 }
 case 'sell':if(s.saleDay!==day){s.saleDay=day;s.sold=0;}need(s.sold+a.quantity<=40,'Daily sales limit reached');need(s.stock>=a.quantity,'Insufficient stock');s.stock-=a.quantity;s.sold+=a.quantity;delta=a.quantity*spec.sale;message='Sold '+a.quantity+' '+spec.resource;break;
 case 'automation':message=a.enabled?'Daily automation enabled':'Daily automation disabled';break;
 case 'liquidate':delta=Math.floor(spec.cost*.4);s.stock=0;s.workers=0;s.population=0;archived=true;message='Holding liquidated';break;
 }
 const result=nextBalance(balance,delta);s.log=[day+' · '+message,...s.log].slice(0,40);
 return {state:s,delta,balance:result,archived,message};
}
