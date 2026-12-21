import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {pool} from './db.js';
import {canManage,canPlay,type AssetStore,type Campaign,type User,type CreditTransaction,type InventoryItem,type InventoryEvent} from '../shared/model.js';
import {AssetError,bankSchema,itemSchema,inventoryMutation,storeRef,canUseStore,canReceiveStore,nextBalance,reduceInventory} from './asset-rules.js';
type Context={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string,privateToGm?:boolean,ownerId?:string|null)=>Promise<void>;fail:(status:number,message:string)=>never};
const query=(sql:string,params:unknown[]=[])=>pool.query(sql,params);
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
const pageCursor=z.string().regex(/^[1-9]\d{0,19}$/).optional();
const refOf=(id:string|null)=>id??'treasury';
const characterId=(ref:string)=>ref==='treasury'?null:ref;
type LockedStore={ref:string;name:string;ownerId:string|null;status:string;balance:number};
export async function transaction<T>(campaignId:string,work:(conn:PoolConnection,treasury:number)=>Promise<T>):Promise<T>{
 const conn=await pool.getConnection();
 try{
  await conn.beginTransaction();
  const c=await conn.query('SELECT treasury FROM campaigns WHERE id=? FOR UPDATE',[campaignId]);
  if(!c.length)throw new AssetError(404,'Campaign not found');
  const result=await work(conn,Number(c[0].treasury));await conn.commit();return result;
 }catch(e){await conn.rollback();throw e;}finally{conn.release();}
}
export async function lockedStore(conn:PoolConnection,c:Campaign,ref:string,treasury:number):Promise<LockedStore>{
 if(ref==='treasury')return {ref,name:'Campaign treasury',ownerId:null,status:'shared',balance:treasury};
 const chars=await conn.query('SELECT id,name,owner_id,status FROM characters WHERE campaign_id=? AND id=? FOR UPDATE',[c.id,ref]);
 if(!chars.length)throw new AssetError(404,'Account not found');
 const wallet=await conn.query('SELECT balance FROM character_wallets WHERE campaign_id=? AND character_id=? FOR UPDATE',[c.id,ref]);
 return {ref,name:chars[0].name,ownerId:chars[0].owner_id,status:chars[0].status,balance:Number(wallet[0]?.balance??0)};
}
export async function writeBalance(conn:PoolConnection,c:Campaign,ref:string,balance:number){
 if(ref==='treasury')await conn.query('UPDATE campaigns SET treasury=? WHERE id=?',[balance,c.id]);
 else await conn.query('INSERT INTO character_wallets(character_id,campaign_id,balance) VALUES (?,?,?) ON DUPLICATE KEY UPDATE balance=VALUES(balance)',[ref,c.id,balance]);
}
export async function stores(u:User,c:Campaign):Promise<AssetStore[]>{
 const rows=await query('SELECT ch.id,ch.name,ch.owner_id,ch.status,COALESCE(w.balance,0) AS balance FROM characters ch LEFT JOIN character_wallets w ON w.character_id=ch.id WHERE ch.campaign_id=? AND (?=TRUE OR (ch.owner_id=? AND ?=TRUE)) ORDER BY ch.status,ch.name',[c.id,canManage(c.role),u.id,c.role==='player']);
 const shared={ownerId:null,status:'shared'};
 return [{id:'treasury',name:'Campaign treasury',status:'shared',balance:c.treasury,canSpend:canUseStore(c.role,u.id,shared,'treasury'),canReceive:canReceiveStore(c.role,u.id,shared,'treasury')},...rows.map((r:any)=>({id:r.id,name:r.name,status:r.status,balance:Number(r.balance),canSpend:canUseStore(c.role,u.id,{ownerId:r.owner_id,status:r.status},r.id),canReceive:canReceiveStore(c.role,u.id,{ownerId:r.owner_id,status:r.status},r.id)}))];
}
function creditRow(r:any):CreditTransaction{return {id:String(r.id),kind:r.kind,fromRef:r.from_ref,toRef:r.to_ref,fromName:r.from_name,toName:r.to_name,amount:Number(r.amount),fromBalance:r.from_balance===null?null:Number(r.from_balance),toBalance:r.to_balance===null?null:Number(r.to_balance),note:r.note,actor:r.actor,createdAt:r.created_at};}
function itemRow(r:any):InventoryItem{return {id:r.id,storeRef:refOf(r.character_id),name:r.name,category:r.category,description:r.description,quantity:Number(r.quantity),equipped:Number(r.equipped),unitValue:Number(r.unit_value),revision:Number(r.revision)};}
function eventRow(r:any):InventoryEvent{return {id:String(r.id),action:r.action,itemName:r.item_name,quantity:Number(r.quantity),fromRef:r.from_ref,toRef:r.to_ref,actor:r.actor,createdAt:r.created_at,details:typeof r.details==='string'?JSON.parse(r.details):r.details};}
export async function lockItem(conn:PoolConnection,c:Campaign,id:string){
 const rows=await conn.query('SELECT * FROM inventory_items WHERE campaign_id=? AND id=? FOR UPDATE',[c.id,id]);
 if(!rows.length)throw new AssetError(404,'Item not found');return itemRow(rows[0]);
}
export async function logInventory(conn:PoolConnection,c:Campaign,u:User,item:InventoryItem,action:InventoryEvent['action'],from:string|null,to:string|null,quantity:number,details:Record<string,unknown>){
 await conn.query('INSERT INTO inventory_events(campaign_id,actor_id,item_id,item_name,action,from_ref,to_ref,quantity,details) VALUES (?,?,?,?,?,?,?,?,?)',[c.id,u.id,item.id,item.name,action,from,to,quantity,JSON.stringify(details)]);
}
export function registerAssetRoutes(app:Express,ctx:Context){
 const path='/api/campaigns/:id';
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req);const c=await ctx.campaign(u,req.params.id);return {u,c};};
 const changeNotice=async(c:Campaign,refs:(LockedStore|null)[])=>{
  if(refs.some(s=>s?.ref==='treasury'))await ctx.notify(c.id);
  else {const owners=[...new Set(refs.map(s=>s?.ownerId).filter(Boolean))];if(!owners.length)await ctx.notify(c.id,true);else for(const owner of owners)await ctx.notify(c.id,true,owner);}
 };
 app.get(path+'/bank',route(async(req,res)=>{
  const {u,c}=await guard(req),before=pageCursor.parse(req.query.before);
  const rows=await query("SELECT CAST(t.id AS CHAR) AS id,t.kind,t.from_ref,t.to_ref,t.from_name,t.to_name,t.amount,t.from_balance,t.to_balance,t.note,t.created_at,u.name AS actor FROM credit_transactions t JOIN users u ON u.id=t.actor_id WHERE t.campaign_id=? AND (?=TRUE OR (?=TRUE AND EXISTS(SELECT 1 FROM characters ch WHERE ch.campaign_id=t.campaign_id AND ch.owner_id=? AND (ch.id=t.from_ref OR ch.id=t.to_ref)))) AND (? IS NULL OR t.id<CAST(? AS UNSIGNED)) ORDER BY t.id DESC LIMIT 51",[c.id,canManage(c.role),c.role==='player',u.id,before??null,before??null]);
  // Players must not learn the balance of a counterparty's account.
  const accounts=await stores(u,c),visible=new Set(accounts.map(a=>a.id));
  const transactions=rows.slice(0,50).map(creditRow).map((r:CreditTransaction)=>({...r,fromBalance:r.fromRef&&visible.has(r.fromRef)?r.fromBalance:null,toBalance:r.toRef&&visible.has(r.toRef)?r.toBalance:null}));
  res.json({accounts,transactions,nextBefore:rows.length>50?transactions[49].id:null});
 }));
 app.post(path+'/bank',route(async(req,res)=>{
  const {u,c}=await guard(req);if(!canPlay(c.role))ctx.fail(403,'Insufficient permissions');
  const b=bankSchema.parse(req.body);
  if(b.kind==='deposit'&&!canManage(c.role))ctx.fail(403,'Only GM may issue credits');
  const from=b.kind==='deposit'?null:b.from,to=b.kind==='expense'?null:b.to;
  if(from===to)ctx.fail(400,'Choose different accounts');
  const result=await transaction(c.id,async(conn,treasury)=>{
   const previous=await conn.query('SELECT CAST(id AS CHAR) AS id,actor_id,kind,from_ref,to_ref,amount,note FROM credit_transactions WHERE campaign_id=? AND request_id=?',[c.id,b.requestId]);
   if(previous.length){const p=previous[0];if(p.actor_id!==u.id||p.kind!==b.kind||p.from_ref!==from||p.to_ref!==to||Number(p.amount)!==b.amount||p.note!==b.note)throw new AssetError(409,'Transaction request conflict');return {id:String(p.id),from:null,to:null,duplicate:true};}
   const src=from?await lockedStore(conn,c,from,treasury):null,dst=to?await lockedStore(conn,c,to,treasury):null;
   if(src&&!canUseStore(c.role,u.id,src,src.ref))throw new AssetError(403,'Insufficient permissions');
   if(dst&&!canReceiveStore(c.role,u.id,dst,dst.ref))throw new AssetError(403,'Insufficient permissions');
   const fromBalance=src?nextBalance(src.balance,-b.amount):null,toBalance=dst?nextBalance(dst.balance,b.amount):null;
   if(src)await writeBalance(conn,c,src.ref,fromBalance!);if(dst)await writeBalance(conn,c,dst.ref,toBalance!);
   const insert=await conn.query('INSERT INTO credit_transactions(campaign_id,request_id,actor_id,kind,from_ref,to_ref,from_name,to_name,amount,from_balance,to_balance,note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',[c.id,b.requestId,u.id,b.kind,from,to,src?.name??null,dst?.name??null,b.amount,fromBalance,toBalance,b.note]);
   return {id:String(insert.insertId),from:src,to:dst,duplicate:false};
  });
  if(!result.duplicate)await changeNotice(c,[result.from,result.to]);res.status(result.duplicate?200:201).json({id:result.id});
 }));
 app.get(path+'/inventory',route(async(req,res)=>{
  const {u,c}=await guard(req),before=pageCursor.parse(req.query.before);
  const assets=await stores(u,c),rows=await query('SELECT i.* FROM inventory_items i LEFT JOIN characters ch ON ch.id=i.character_id WHERE i.campaign_id=? AND (i.character_id IS NULL OR ?=TRUE OR (ch.owner_id=? AND ?=TRUE)) ORDER BY i.name,i.created_at',[c.id,canManage(c.role),u.id,c.role==='player']);
  const logs=await query("SELECT CAST(e.id AS CHAR) AS id,e.action,e.item_name,e.quantity,e.from_ref,e.to_ref,e.created_at,e.details,u.name AS actor FROM inventory_events e JOIN users u ON u.id=e.actor_id WHERE e.campaign_id=? AND (?=TRUE OR (?=TRUE AND EXISTS(SELECT 1 FROM characters ch WHERE ch.campaign_id=e.campaign_id AND ch.owner_id=? AND (ch.id=e.from_ref OR ch.id=e.to_ref)))) AND (? IS NULL OR e.id<CAST(? AS UNSIGNED)) ORDER BY e.id DESC LIMIT 51",[c.id,canManage(c.role),c.role==='player',u.id,before??null,before??null]);
  const events=logs.slice(0,50).map(eventRow);
  res.json({stores:assets,items:rows.map(itemRow),events,nextBefore:logs.length>50?events[49].id:null});
 }));
 app.post(path+'/inventory',route(async(req,res)=>{
  const {u,c}=await guard(req);if(!canManage(c.role))ctx.fail(403,'Only GM may grant items');
  const b=z.object({store:storeRef,item:itemSchema}).strict().parse(req.body);if(b.item.quantity===0)ctx.fail(400,'Quantity must be positive');
  const created=await transaction(c.id,async(conn,treasury)=>{
   const dest=await lockedStore(conn,c,b.store,treasury);
   const item:InventoryItem={id:randomUUID(),storeRef:b.store,revision:1,...b.item};
   await conn.query('INSERT INTO inventory_items(id,campaign_id,character_id,name,category,description,quantity,equipped,unit_value) VALUES (?,?,?,?,?,?,?,?,?)',[item.id,c.id,characterId(b.store),item.name,item.category,item.description,item.quantity,item.equipped,item.unitValue]);
   await logInventory(conn,c,u,item,'grant',null,dest.ref,item.quantity,{after:item});return {item,dest};
  });
  await changeNotice(c,[created.dest]);res.status(201).json(created.item);
 }));
 app.patch(path+'/inventory/:itemId',route(async(req,res)=>{
  const {u,c}=await guard(req);if(!canManage(c.role))ctx.fail(403,'Only GM may adjust items');
  const b=z.object({item:itemSchema,revision:z.number().int().min(1)}).strict().parse(req.body);
  const result=await transaction(c.id,async(conn,treasury)=>{
   const old=await lockItem(conn,c,req.params.itemId);if(old.revision!==b.revision)throw new AssetError(409,'Item changed; reopen before saving');
   const src=await lockedStore(conn,c,old.storeRef,treasury),item={...old,...b.item,revision:old.revision+1};
   await conn.query('UPDATE inventory_items SET name=?,category=?,description=?,quantity=?,equipped=?,unit_value=?,revision=revision+1 WHERE id=? AND campaign_id=?',[item.name,item.category,item.description,item.quantity,item.equipped,item.unitValue,item.id,c.id]);
   await logInventory(conn,c,u,item,'adjust',src.ref,src.ref,item.quantity-old.quantity,{before:old,after:item});return {item,src};
  });
  await changeNotice(c,[result.src]);res.json(result.item);
 }));
 app.post(path+'/inventory/:itemId/action',route(async(req,res)=>{
  const {u,c}=await guard(req);if(!canPlay(c.role))ctx.fail(403,'Insufficient permissions');
  const b=inventoryMutation.parse(req.body);
  const result=await transaction(c.id,async(conn,treasury)=>{
   const old=await lockItem(conn,c,req.params.itemId);
   if(old.revision!==b.revision)throw new AssetError(409,'Item changed; reopen before saving');
   const src=await lockedStore(conn,c,old.storeRef,treasury);
   if(!canUseStore(c.role,u.id,src,src.ref))throw new AssetError(403,'Insufficient permissions');
   let dest:LockedStore|null=null;
   let changes:{quantity:number;equipped:number};
   if(b.action==='equip'){if(b.amount>old.quantity)throw new AssetError(400,'Equipped quantity exceeds stock');changes={quantity:old.quantity,equipped:b.amount};}
   else changes=reduceInventory(old.quantity,old.equipped,b.amount);
   if(b.action==='transfer'){
    if(b.to===src.ref)throw new AssetError(400,'Choose different stores');
    dest=await lockedStore(conn,c,b.to,treasury);
    if(!canReceiveStore(c.role,u.id,dest,dest.ref))throw new AssetError(403,'Insufficient permissions');
    const movedId=randomUUID();
    await conn.query('INSERT INTO inventory_items(id,campaign_id,character_id,name,category,description,quantity,equipped,unit_value) VALUES (?,?,?,?,?,?,?,?,?)',[movedId,c.id,characterId(dest.ref),old.name,old.category,old.description,b.amount,0,old.unitValue]);
    await logInventory(conn,c,u,old,'transfer',src.ref,dest.ref,b.amount,{before:old,remaining:changes,movedId});
   }else await logInventory(conn,c,u,old,b.action,src.ref,src.ref,b.amount,{before:old,after:changes});
   await conn.query('UPDATE inventory_items SET quantity=?,equipped=?,revision=revision+1 WHERE id=? AND campaign_id=?',[changes.quantity,changes.equipped,old.id,c.id]);
   return {src,dest};
  });
  await changeNotice(c,[result.src,result.dest]);res.json({ok:true});
 }));
}
