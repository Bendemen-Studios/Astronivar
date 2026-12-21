import {randomUUID} from 'node:crypto';
import type {Express,Request,Response,NextFunction} from 'express';
import {z} from 'zod';
import {pool} from './db.js';
import {transaction} from './asset-routes.js';
import {AssetError} from './asset-rules.js';
import {canManage,MAX_CREDITS,type Campaign,type User} from '../shared/model.js';
type Ctx={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string)=>Promise<void>};
const wrap=(f:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void f(req,res).catch(next);
const day=()=>new Date().toISOString().slice(0,10);
export const businessAutomationSchema=z.object({enabled:z.boolean(),dailyIncome:z.number().int().min(0).max(1000000),payroll:z.boolean()}).strict();
export function registerBusinessAutomation(app:Express,ctx:Ctx){
 const path='/api/campaigns/:id/business/:businessId/automation';
 async function scope(req:Request){const u=await ctx.requireUser(req),c=await ctx.campaign(u,req.params.id),id=z.string().uuid().parse(req.params.businessId);if(!canManage(c.role))throw new AssetError(403,'Only a GM can configure background businesses');return {c,id};}
 app.get(path,wrap(async(req,res)=>{const {c,id}=await scope(req);const [row]=await pool.query('SELECT a.* FROM businesses b LEFT JOIN business_automation a ON a.business_id=b.id WHERE b.id=? AND b.campaign_id=?',[id,c.id]);if(!row)throw new AssetError(404,'Business not found');res.json({enabled:!!row.enabled,dailyIncome:Number(row.daily_income||0),payroll:!!row.payroll,lastDay:row.last_day||null});}));
 app.put(path,wrap(async(req,res)=>{const {c,id}=await scope(req),b=businessAutomationSchema.parse(req.body);await transaction(c.id,async db=>{const [r]=await db.query('SELECT id FROM businesses WHERE id=? AND campaign_id=?',[id,c.id]);if(!r)throw new AssetError(404,'Business not found');await db.query('INSERT INTO business_automation(business_id,campaign_id,enabled,daily_income,payroll,last_day) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE last_day=IF(enabled=FALSE AND VALUES(enabled)=TRUE,VALUES(last_day),last_day),enabled=VALUES(enabled),daily_income=VALUES(daily_income),payroll=VALUES(payroll)',[id,c.id,b.enabled,b.dailyIncome,b.payroll,day()]);});await ctx.notify(c.id);res.json({ok:true});}));
}
export function startBusinessAutomation(notify:Ctx['notify']){
 let busy=false;
 const tick=async()=>{if(busy)return;busy=true;try{
  const today=day(),period=today.slice(0,7);
  const rows=await pool.query("SELECT a.business_id,a.campaign_id FROM business_automation a JOIN businesses b ON b.id=a.business_id AND b.campaign_id=a.campaign_id WHERE a.enabled AND b.status='active' AND (a.last_day IS NULL OR a.last_day<?) ORDER BY a.last_day LIMIT 100",[today]);
  for(const item of rows)try{
   const changed=await transaction(item.campaign_id,async db=>{
    const [a]=await db.query('SELECT a.*,b.balance,b.status,b.name,c.created_by FROM business_automation a JOIN businesses b ON b.id=a.business_id JOIN campaigns c ON c.id=a.campaign_id WHERE a.business_id=? AND a.campaign_id=? FOR UPDATE',[item.business_id,item.campaign_id]);
    if(!a?.enabled||a.status!=='active'||a.last_day>=today)return false;
    let balance=Number(a.balance);const income=Math.min(Number(a.daily_income),MAX_CREDITS-balance);
    if(income>0){balance+=income;await db.query("INSERT INTO business_transactions(campaign_id,business_id,request_id,actor_id,kind,amount,balance,note) VALUES(?,?,?,?,'income',?,?,?)",[a.campaign_id,a.business_id,randomUUID(),a.created_by,income,balance,'Automated daily revenue · '+today]);}
    if(a.payroll){
     const staff=await db.query("SELECT s.id,s.name,s.salary,s.character_id FROM business_staff s WHERE s.business_id=? AND s.status='employed' AND s.salary>0 AND NOT EXISTS(SELECT 1 FROM business_transactions t WHERE t.staff_id=s.id AND t.period=?) ORDER BY s.id FOR UPDATE",[a.business_id,period]);
     for(const employee of staff){const salary=Number(employee.salary);if(salary>balance)continue;
      if(employee.character_id){const [ch]=await db.query("SELECT ch.name,COALESCE(w.balance,0) AS balance FROM characters ch LEFT JOIN character_wallets w ON w.character_id=ch.id WHERE ch.id=? AND ch.campaign_id=? AND ch.status='active' FOR UPDATE",[employee.character_id,a.campaign_id]);if(!ch||Number(ch.balance)+salary>MAX_CREDITS)continue;
       const next=Number(ch.balance)+salary;await db.query('INSERT INTO character_wallets(character_id,campaign_id,balance) VALUES(?,?,?) ON DUPLICATE KEY UPDATE balance=VALUES(balance)',[employee.character_id,a.campaign_id,next]);
       await db.query("INSERT INTO credit_transactions(campaign_id,request_id,actor_id,kind,to_ref,to_name,amount,to_balance,note) VALUES(?,?,?,'deposit',?,?,?,?,?)",[a.campaign_id,randomUUID(),a.created_by,employee.character_id,ch.name,salary,next,'Automatic business payroll · '+period]);
      }
      balance-=salary;await db.query("INSERT INTO business_transactions(campaign_id,business_id,request_id,actor_id,kind,amount,balance,store_ref,staff_id,period,note) VALUES(?,?,?,?,'salary',?,?,?,?,?,?)",[a.campaign_id,a.business_id,randomUUID(),a.created_by,salary,balance,employee.character_id,employee.id,period,'Automatic monthly payroll · '+period]);
     }
    }
    await db.query('UPDATE businesses SET balance=?,revision=revision+1 WHERE id=?',[balance,a.business_id]);await db.query('UPDATE business_automation SET last_day=? WHERE business_id=?',[today,a.business_id]);return true;
   });if(changed)await notify(item.campaign_id);
  }catch(e){console.error('Business automation failed',e);}
 }catch(e){console.error('Background business scheduler failed',e);}finally{busy=false;}};
 void tick();setInterval(()=>void tick(),60000).unref();
}
