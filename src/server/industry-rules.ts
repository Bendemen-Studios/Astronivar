import {createHash} from 'node:crypto';
import {z} from 'zod';
import {AssetError,nextBalance} from './asset-rules.js';
import {resources,facilityKeys,facilities,basePrices,type IndustryState,type Resource,type Facility,type Stock} from '../shared/industry.js';
export const STOCK_LIMIT=10000,DAILY_TRADE_LIMIT=40;
const fail=(message:string)=>{throw new AssetError(409,message);};
export const today=()=>new Date().toISOString().slice(0,10);
export const newIndustry=():IndustryState=>({facilities:[],stock:{ore:0,alloy:0,components:0,services:0},automation:false,autoSell:null,lastCycle:null,day:'',traded:0,contractDay:null,influence:0,revision:0,log:[],siteId:null});
export const log=(s:IndustryState,message:string)=>{s.log=[message,...s.log].slice(0,24);};
export function resetDay(s:IndustryState,day:string){if(s.day!==day){s.day=day;s.traded=0;}}
export function stockDelta(stock:Stock,resource:Resource,delta:number){const value=stock[resource]+delta;if(!Number.isSafeInteger(value)||value<0||value>STOCK_LIMIT)fail('Insufficient stock or storage capacity');stock[resource]=value;}
export function build(s:IndustryState,kind:Facility,siteKind:string,siteId:string,balance:number){
 const spec=facilities[kind];if(s.facilities.includes(kind))fail('Facility already built');
 if(!(spec.sites as readonly string[]).includes(siteKind))fail('Facility cannot be built at this location');
 if(s.siteId&&s.siteId!==siteId)fail('Business has moved from its industrial site');
 const next=nextBalance(balance,-spec.cost);s.siteId=siteId;s.facilities.push(kind);log(s, 'Built '+spec.name);return next;
}
export function runCycle(s:IndustryState,day:string){
 if(s.lastCycle===day)fail('Production already ran today');
 if(!s.facilities.length)fail('Build a facility first');resetDay(s,day);
 for(const kind of facilityKeys){if(!s.facilities.includes(kind))continue;
  const f=facilities[kind];if((f.input&&s.stock[f.input.resource]<f.input.amount)||s.stock[f.output]+f.amount>STOCK_LIMIT){log(s,f.name+' paused — missing inputs or storage full');continue;}
  if(f.input)stockDelta(s.stock,f.input.resource,-f.input.amount);stockDelta(s.stock,f.output,f.amount);log(s,f.name+' produced '+f.amount+' '+f.output);
 }
 s.lastCycle=day;
}
export function prices(resource:Resource,competition:number,influence:number){
 const base=basePrices[resource],rivals=Math.min(8,Math.max(0,competition-1)),discount=Math.min(10,Math.floor(influence/5));
 return {buy:Math.max(1,Math.ceil(base*(125-discount)/100)),sell:Math.max(1,Math.floor(base*(85-rivals*5)/100))};
}
export function marketTrade(s:IndustryState,day:string,resource:Resource,quantity:number,side:'buy'|'sell',balance:number,competition:number){
 resetDay(s,day);if(!Number.isInteger(quantity)||quantity<1||s.traded+quantity>DAILY_TRADE_LIMIT)fail('Daily NPC trade limit exceeded');
 const unit=prices(resource,competition,s.influence)[side],total=unit*quantity,next=nextBalance(balance,side==='buy'?-total:total);
 stockDelta(s.stock,resource,side==='buy'?quantity:-quantity);s.traded+=quantity;log(s,(side==='buy'?'Purchased ':'Sold ')+quantity+' '+resource+' · '+total+' cr');return {balance:next,total};
}
export function dailyContract(businessId:string,day:string){
 const b=createHash('sha256').update('astronivar-contract:'+businessId+':'+day).digest(),resource=resources[b[0]%resources.length],quantity=2+b[1]%5;
 return {resource,quantity,reward:Math.ceil(quantity*basePrices[resource]*1.3)};
}
export function fulfillContract(s:IndustryState,businessId:string,day:string,balance:number){
 if(s.contractDay===day)fail('Daily contract already fulfilled');const c=dailyContract(businessId,day),next=nextBalance(balance,c.reward);
 stockDelta(s.stock,c.resource,-c.quantity);s.contractDay=day;s.influence=Math.min(1000,s.influence+2);log(s,'Completed local contract · '+c.reward+' cr');return {balance:next,total:c.reward};
}
export function validateSale(s:IndustryState,b:IndustryState,resource:Resource,quantity:number,price:number,sellerBalance:number,buyerBalance:number){
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>1000||!Number.isSafeInteger(price)||price<1||price>10000000)fail('Invalid alliance trade');
 if(s.stock[resource]<quantity||b.stock[resource]+quantity>STOCK_LIMIT)fail('Stock or storage capacity changed');
 const seller=nextBalance(sellerBalance,price),buyer=nextBalance(buyerBalance,-price);
 stockDelta(s.stock,resource,-quantity);stockDelta(b.stock,resource,quantity);return {seller,buyer};
}
export function canIndustryManage(gm:boolean,player:boolean,automatic:boolean,owner:boolean,paused:boolean){return !paused&&(gm||(player&&automatic&&owner));}
const uuid=z.string().uuid(),resource=z.enum(resources),qty=z.number().int().min(1).max(1000),revision=z.number().int().min(0).max(2147483647);
export const industryAction=z.discriminatedUnion('action',[
 z.object({action:z.literal('build'),kind:z.enum(facilityKeys),revision}).strict(),
 z.object({action:z.literal('cycle'),revision}).strict(),
 z.object({action:z.literal('automation'),enabled:z.boolean(),autoSell:resource.nullable(),revision}).strict(),
 z.object({action:z.literal('market'),resource,quantity:qty,side:z.enum(['buy','sell']),revision}).strict(),
 z.object({action:z.literal('contract'),revision}).strict(),
 z.object({action:z.literal('offer'),allianceId:uuid,resource,quantity:qty,price:z.number().int().min(1).max(10000000),revision}).strict(),
 z.object({action:z.literal('cancel'),offerId:uuid,revision}).strict(),
 z.object({action:z.literal('purchase'),offerId:uuid,revision}).strict(),
 z.object({action:z.literal('relocate'),revision}).strict()
]);
