import {z} from 'zod';
import {MAX_CREDITS} from '../shared/model.js';
import {storeRef,credits,nextBalance,AssetError} from './asset-rules.js';
const uuid=z.string().uuid(),text=(n:number)=>z.string().trim().min(1).max(n);
export const businessSchema=z.object({name:text(120),category:text(60),description:z.string().trim().max(4000),ownerCharacterId:uuid.nullable(),locationId:uuid.nullable(),status:z.enum(['active','closed'])}).strict();
export const employeeSchema=z.object({characterId:uuid.nullable(),name:text(120),duty:text(100),salary:z.number().int().min(0).max(MAX_CREDITS),status:z.enum(['employed','inactive'])}).strict();
export const periodSchema=z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const base={requestId:uuid,note:text(300)};
export const businessTransactionSchema=z.discriminatedUnion('kind',[
 z.object({...base,kind:z.literal('income'),amount:credits}).strict(),
 z.object({...base,kind:z.literal('expense'),amount:credits}).strict(),
 z.object({...base,kind:z.literal('fund'),amount:credits,store:storeRef}).strict(),
 z.object({...base,kind:z.literal('withdraw'),amount:credits,store:storeRef}).strict(),
 z.object({...base,kind:z.literal('salary'),staffId:uuid,period:periodSchema,amount:credits}).strict()
]);
export function businessBalance(current:number,kind:z.infer<typeof businessTransactionSchema>['kind'],amount:number,status:string){
 if(status!=='active'&&kind!=='withdraw')throw new AssetError(400,'Business is closed');
 if(!Number.isSafeInteger(amount)||amount<1||amount>MAX_CREDITS)throw new AssetError(400,'Invalid amount');
 return nextBalance(current,kind==='income'||kind==='fund'?amount:-amount);
}
