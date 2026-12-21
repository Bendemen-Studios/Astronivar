import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {pool} from './db.js';
import {canManage,type Campaign,type User} from '../shared/model.js';
import {AssetError,nextBalance} from './asset-rules.js';
import {transaction,lockedStore,writeBalance,stores} from './asset-routes.js';
import {businessSchema,employeeSchema,businessTransactionSchema,businessBalance} from './business-rules.js';
import type {Business,Employee,BusinessTransaction,BusinessData} from '../shared/business.js';
type Context={requireUser:(r:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string,privateToGm?:boolean,ownerId?:string|null)=>Promise<void>;fail:(status:number,message:string)=>never};
const path='/api/campaigns/:id/business',uuid=z.string().uuid(),rev=z.number().int().min(0).max(4294967295);
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
const query=(sql:string,p:unknown[]=[])=>pool.query(sql,p);
const businessRow=(r:any):Business=>({id:r.id,name:r.name,category:r.category,description:r.description,status:r.status,ownerCharacterId:r.owner_character_id,ownerName:r.owner_name,locationId:r.location_id,locationName:r.location_name,balance:Number(r.balance),revision:Number(r.revision)});
const employeeRow=(r:any):Employee=>({id:r.id,businessId:r.business_id,characterId:r.character_id,characterName:r.character_name,name:r.name,duty:r.duty,salary:Number(r.salary),status:r.status,revision:Number(r.revision)});
const transactionRow=(r:any):BusinessTransaction=>({id:String(r.id),businessId:r.business_id,kind:r.kind,amount:Number(r.amount),balance:Number(r.balance),storeRef:r.store_ref,staffId:r.staff_id,period:r.period,note:r.note,createdAt:r.created_at});
async function lockBusiness(conn:PoolConnection,c:Campaign,id:string){
 const rows=await conn.query('SELECT * FROM businesses WHERE campaign_id=? AND id=? FOR UPDATE',[c.id,id]);if(!rows.length)throw new AssetError(404,'Business not found');return rows[0];
}
async function checkCharacter(conn:PoolConnection,c:Campaign,id:string|null){if(id&&!((await conn.query('SELECT id FROM characters WHERE campaign_id=? AND id=?',[c.id,id])).length))throw new AssetError(400,'Character not in campaign');}
export function registerBusinessRoutes(app:Express,ctx:Context){
 async function guard(req:Request,gm=true){const u=await ctx.requireUser(req),c=await ctx.campaign(u,req.params.id);if(gm&&!canManage(c.role))ctx.fail(403,'Insufficient permissions');return {u,c};}
 app.get(path,route(async(req,res)=>{
  const {u,c}=await guard(req,false),gm=canManage(c.role),before=z.string().regex(/^[1-9]\d{0,19}$/).optional().parse(req.query.before);
  const scope=' WHERE b.campaign_id=? AND (?=TRUE OR (?=TRUE AND ownch.owner_id=?))',args=[c.id,gm,c.role==='player',u.id];
  const companies=await query('SELECT b.*,ownch.name AS owner_name,IF((l.hidden OR l.archived) AND NOT ?,NULL,l.name) AS location_name FROM businesses b LEFT JOIN characters ownch ON ownch.id=b.owner_character_id LEFT JOIN galaxy_locations l ON l.id=b.location_id'+scope+' ORDER BY b.name',[gm,...args]);
  const staff=await query('SELECT s.*,ch.name AS character_name FROM business_staff s JOIN businesses b ON b.id=s.business_id LEFT JOIN characters ownch ON ownch.id=b.owner_character_id LEFT JOIN characters ch ON ch.id=s.character_id'+scope+' ORDER BY s.name',args);
  const history=await query('SELECT CAST(t.id AS CHAR) AS id,t.business_id,t.kind,t.amount,t.balance,t.store_ref,t.staff_id,t.period,t.note,t.created_at FROM business_transactions t JOIN businesses b ON b.id=t.business_id LEFT JOIN characters ownch ON ownch.id=b.owner_character_id'+scope+' AND (? IS NULL OR t.id<CAST(? AS UNSIGNED)) ORDER BY t.id DESC LIMIT 51',[...args,before??null,before??null]);
  // Players see only assigned businesses, not other character IDs or secret locations.
  const result:BusinessData={businesses:companies.map((r:any)=>{const b=businessRow(r);return gm?b:{...b,locationId:b.locationName?b.locationId:null};}),staff:staff.map((r:any)=>{const s=employeeRow(r);return gm?s:{...s,characterId:null};}),transactions:history.slice(0,50).map((r:any)=>{const t=transactionRow(r);return gm?t:{...t,storeRef:null};}),accounts:gm?await stores(u,c):[],nextBefore:history.length>50?String(history[49].id):null};
  res.json(result);
 }));
 async function save(req:Request,res:Response,editing:boolean){
  const {c}=await guard(req),b=z.object({business:businessSchema,revision:editing?rev.min(1):z.literal(0)}).strict().parse(req.body),d=b.business,id=editing?uuid.parse(req.params.businessId):randomUUID();
  await transaction(c.id,async conn=>{
   await checkCharacter(conn,c,d.ownerCharacterId);
   if(d.locationId&&!(await conn.query('SELECT id FROM galaxy_locations WHERE campaign_id=? AND id=? AND archived=FALSE',[c.id,d.locationId])).length)ctx.fail(400,'Location unavailable');
   if(editing){const old=await lockBusiness(conn,c,id);if(Number(old.revision)!==b.revision)ctx.fail(409,'Business changed; reload');
    await conn.query('UPDATE businesses SET name=?,category=?,description=?,owner_character_id=?,location_id=?,status=?,revision=revision+1 WHERE campaign_id=? AND id=?',[d.name,d.category,d.description,d.ownerCharacterId,d.locationId,d.status,c.id,id]);}
   else await conn.query('INSERT INTO businesses(id,campaign_id,name,category,description,owner_character_id,location_id,status) VALUES (?,?,?,?,?,?,?,?)',[id,c.id,d.name,d.category,d.description,d.ownerCharacterId,d.locationId,d.status]);
  });await ctx.notify(c.id);res.status(editing?200:201).json({id});
 }
 app.post(path,route((req,res)=>save(req,res,false)));
 app.patch(path+'/:businessId',route((req,res)=>save(req,res,true)));
 async function staffSave(req:Request,res:Response,edit:boolean){
  const {c}=await guard(req),id=uuid.parse(req.params.businessId),staffId=edit?uuid.parse(req.params.staffId):randomUUID(),b=z.object({employee:employeeSchema,revision:edit?rev.min(1):z.literal(0)}).strict().parse(req.body),d=b.employee;
  await transaction(c.id,async conn=>{
   const company=await lockBusiness(conn,c,id);if(company.status!=='active'&&!edit)ctx.fail(400,'Business is closed');await checkCharacter(conn,c,d.characterId);
   if(edit){const rows=await conn.query('SELECT revision FROM business_staff WHERE business_id=? AND id=? FOR UPDATE',[id,staffId]);if(!rows.length)ctx.fail(404,'Employee not found');if(Number(rows[0].revision)!==b.revision)ctx.fail(409,'Employee changed; reload');
    await conn.query('UPDATE business_staff SET character_id=?,name=?,duty=?,salary=?,status=?,revision=revision+1 WHERE business_id=? AND id=?',[d.characterId,d.name,d.duty,d.salary,d.status,id,staffId]);}
   else await conn.query('INSERT INTO business_staff(id,business_id,character_id,name,duty,salary,status) VALUES (?,?,?,?,?,?,?)',[staffId,id,d.characterId,d.name,d.duty,d.salary,d.status]);
  });await ctx.notify(c.id);res.status(edit?200:201).json({id:staffId});
 }
 app.post(path+'/:businessId/staff',route((req,res)=>staffSave(req,res,false)));
 app.patch(path+'/:businessId/staff/:staffId',route((req,res)=>staffSave(req,res,true)));
 app.post(path+'/:businessId/transactions',route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.businessId),b=businessTransactionSchema.parse(req.body);
  const result=await transaction(c.id,async(conn,treasury)=>{
   const previous=await conn.query('SELECT CAST(id AS CHAR) AS id,business_id,actor_id,kind,amount,store_ref,staff_id,period,note FROM business_transactions WHERE campaign_id=? AND request_id=?',[c.id,b.requestId]);
   const staffId=b.kind==='salary'?b.staffId:null,period=b.kind==='salary'?b.period:null;
   const store='store' in b?b.store:null;
   if(previous.length){const p=previous[0];if(p.business_id!==id||p.actor_id!==u.id||p.kind!==b.kind||Number(p.amount)!==b.amount||p.staff_id!==staffId||p.period!==period||p.note!==b.note||(b.kind!=='salary'&&p.store_ref!==store))throw new AssetError(409,'Transaction request conflict');return {id:String(p.id),duplicate:true};}
   const company=await lockBusiness(conn,c,id);let ref=store;
   if(b.kind==='salary'){
    const staff=await conn.query('SELECT * FROM business_staff WHERE business_id=? AND id=? FOR UPDATE',[id,b.staffId]);if(!staff.length||staff[0].status!=='employed')ctx.fail(400,'Employee not active');
    if(Number(staff[0].salary)!==b.amount)ctx.fail(409,'Salary changed; reload');
    if((await conn.query('SELECT id FROM business_transactions WHERE staff_id=? AND period=?',[b.staffId,b.period])).length)ctx.fail(409,'Salary already paid for this period');
    ref=staff[0].character_id;
   }
   const balance=businessBalance(Number(company.balance),b.kind,b.amount,company.status);
   if(ref){const account=await lockedStore(conn,c,ref,treasury),debit=b.kind==='fund',after=nextBalance(account.balance,debit?-b.amount:b.amount);
    await writeBalance(conn,c,ref,after);
    await conn.query('INSERT INTO credit_transactions(campaign_id,request_id,actor_id,kind,from_ref,to_ref,from_name,to_name,amount,from_balance,to_balance,note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',[c.id,randomUUID(),u.id,debit?'expense':'deposit',debit?ref:null,debit?null:ref,debit?account.name:null,debit?null:account.name,b.amount,debit?after:null,debit?null:after,('Business: '+company.name+' · '+b.note).slice(0,300)]);
   }
   const r=await conn.query('INSERT INTO business_transactions(campaign_id,business_id,request_id,actor_id,kind,amount,balance,store_ref,staff_id,period,note) VALUES (?,?,?,?,?,?,?,?,?,?,?)',[c.id,id,b.requestId,u.id,b.kind,b.amount,balance,ref,staffId,period,b.note]);
   await conn.query('UPDATE businesses SET balance=?,revision=revision+1 WHERE id=? AND campaign_id=?',[balance,id,c.id]);return {id:String(r.insertId),duplicate:false};
  });if(!result.duplicate)await ctx.notify(c.id);res.status(result.duplicate?200:201).json(result);
 }));
}
