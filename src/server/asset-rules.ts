import {z} from 'zod';
import {MAX_CREDITS,MAX_ITEMS,canManage,type Role} from '../shared/model.js';
export const storeRef=z.union([z.literal('treasury'),z.string().uuid()]);
export const credits=z.number().int().min(1).max(MAX_CREDITS);
const note=z.string().trim().min(1).max(300);
export const bankSchema=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('deposit'),to:storeRef,amount:credits,note,requestId:z.string().uuid()}).strict(),
 z.object({kind:z.literal('expense'),from:storeRef,amount:credits,note,requestId:z.string().uuid()}).strict(),
 z.object({kind:z.literal('transfer'),from:storeRef,to:storeRef,amount:credits,note,requestId:z.string().uuid()}).strict()
]);
export const itemSchema=z.object({name:z.string().trim().min(1).max(100),category:z.string().trim().min(1).max(60),description:z.string().trim().max(4000),quantity:z.number().int().min(0).max(MAX_ITEMS),equipped:z.number().int().min(0).max(MAX_ITEMS),unitValue:z.number().int().min(0).max(MAX_CREDITS)}).refine(i=>i.equipped<=i.quantity,{message:'Equipped quantity exceeds stock'});
export const inventoryMutation=z.discriminatedUnion('action',[
 z.object({action:z.literal('consume'),amount:z.number().int().min(1).max(MAX_ITEMS),revision:z.number().int().min(1)}).strict(),
 z.object({action:z.literal('equip'),amount:z.number().int().min(0).max(MAX_ITEMS),revision:z.number().int().min(1)}).strict(),
 z.object({action:z.literal('transfer'),amount:z.number().int().min(1).max(MAX_ITEMS),to:storeRef,revision:z.number().int().min(1)}).strict()
]);
export class AssetError extends Error{constructor(public status:number,message:string){super(message);}}
export function nextBalance(current:number,delta:number){
 if(!Number.isSafeInteger(current)||!Number.isSafeInteger(delta)||current<0||current>MAX_CREDITS)throw new AssetError(400,'Invalid credit amount');
 const value=current+delta;
 if(value<0)throw new AssetError(400,'Insufficient credits');
 if(value>MAX_CREDITS)throw new AssetError(400,'Credit balance limit');
 return value;
}
export function canUseStore(role:Role,userId:string,store:{ownerId:string|null;status:string},ref:string){
 return canManage(role)||(role==='player'&&ref!=='treasury'&&store.status==='active'&&store.ownerId===userId);
}
export function canReceiveStore(role:Role,userId:string,store:{ownerId:string|null;status:string},ref:string){
 return canManage(role)||(role==='player'&&(ref==='treasury'||(store.status==='active'&&store.ownerId===userId)));
}
export function reduceInventory(quantity:number,equipped:number,amount:number){
 if(!Number.isInteger(amount)||amount<1||amount>quantity)throw new AssetError(400,'Insufficient quantity');
 const remaining=quantity-amount;
 return {quantity:remaining,equipped:Math.min(equipped,remaining)};
}
