import {enqueueMail} from './legal-mail.js';
import {purchaseSummary} from './legal-rules.js';
import {randomBytes} from 'node:crypto';
import type {Express,Request,Response,NextFunction} from 'express';
import express from 'express';
import rateLimit from 'express-rate-limit';
import {z} from 'zod';
import {pool} from './db.js';
import {transaction} from './asset-routes.js';
import {AssetError} from './asset-rules.js';
import {planState,validateMember} from './plan-db.js';
import {accessRules,type PlanView} from '../shared/plans.js';
import {addMonthUTC,fits} from './plan-rules.js';
import {providerMode,mollie,validPayment} from './mollie.js';
import {stopLegacyRenewal} from './subscription-cancel-rules.js';
import type {Campaign,User} from '../shared/model.js';
import type {PoolConnection} from 'mariadb';
import {requireStoredTier} from './billing-tier-storage.js';
const token=z.string().regex(/^[a-f0-9]{48}$/);
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
type Ctx={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string)=>Promise<void>};
const origin=()=>process.env.APP_ORIGIN!;
async function owner(db:PoolConnection,id:string,user:User){
 const rows=await db.query('SELECT created_by FROM campaigns WHERE id=?',[id]);return rows[0]?.created_by===user.id||user.isAdmin;
}
async function applyPayment(id:string){
 const p=await mollie('/payments/'+encodeURIComponent(id));
 const rows=await pool.query('SELECT campaign_id,attempt_id FROM campaign_billing WHERE first_payment_id=? OR subscription_id=?',[p.id,p.subscriptionId||'']);
 if(!rows.length)return;
 const cid=rows[0].campaign_id,attempt=rows[0].attempt_id;
 await transaction(cid,async db=>{
  const [row]=await db.query('SELECT * FROM campaign_billing WHERE campaign_id=? FOR UPDATE',[cid]);
  if(!row||row.attempt_id!==attempt)return;
  // Verify authoritative provider status, amount, payer/customer, and subscription IDs.
  if(p.customerId!==row.customer_id||p.mode!==row.provider_mode||p.mode!==providerMode())return;
  if(p.id===row.first_payment_id&&['failed','expired','canceled'].includes(p.status)&&row.state==='pending'){
   await db.query("UPDATE campaign_billing SET state='failed',checkout_url=NULL WHERE campaign_id=?",[cid]);return;
  }
  if(!validPayment(p,row)){
   if(Number(p.amountRefunded?.value||0)>0||Number(p.amountChargedBack?.value||0)>0){
    const recorded=await db.query('SELECT payment_id FROM campaign_payments WHERE payment_id=? AND attempt_id=?',[p.id,attempt]);
    if(recorded.length){if(row.subscription_id&&row.state!=='cancelled')await mollie('/customers/'+row.customer_id+'/subscriptions/'+row.subscription_id,'DELETE');await db.query("UPDATE campaign_billing SET paid_until=0,state='cancelled' WHERE campaign_id=?",[cid]);}
   }
   return;
  }
  const already=await db.query('SELECT payment_id FROM campaign_payments WHERE payment_id=?',[p.id]);if(already.length)return;
  const [withdrawal]=await db.query('SELECT attempt_id FROM withdrawal_requests WHERE attempt_id=?',[attempt]);
  const [payer]=await db.query('SELECT email FROM users WHERE id=?',[row.payer_id]);
  const paid=Date.parse(p.paidAt||'');if(!Number.isFinite(paid))throw new AssetError(502,'Invalid payment timestamp');
  const until=addMonthUTC(Math.max(paid,Number(row.paid_until)||0));
  await db.query('INSERT INTO campaign_payments(payment_id,campaign_id,attempt_id,paid_at,expires_at) VALUES(?,?,?,?,?)',[p.id,cid,attempt,paid,until]);
  await db.query("UPDATE campaign_billing SET paid_until=?,subscription_id=?,state=IF(subscription_id IS NULL,'cancelled',state),checkout_url=NULL WHERE campaign_id=?",[withdrawal?0:until,row.subscription_id,cid]);
  await db.query('UPDATE purchase_contracts SET paid_ms=COALESCE(paid_ms,?) WHERE attempt_id=?',[paid,attempt]);
  const [contract]=await db.query('SELECT terms_text FROM purchase_contracts WHERE attempt_id=?',[attempt]);
  if(payer?.email)await enqueueMail(db,'payment-'+p.id,payer.email,'Astronivar payment confirmation',(contract?.terms_text??purchaseSummary(requireStoredTier(row.tier),origin()))+'\n\nPayment '+p.id+' · '+p.amount.value+' EUR · '+new Date(paid).toISOString()+'\n'+(withdrawal?'Withdrawal received; payment will be reviewed.':'Subscriptions are discontinued; please contact info@bendemen.nl regarding this historical payment.'));
 });
}
async function cancelBilling(id:string,u:User){
  await transaction(id,async db=>{
   const [b]=await db.query('SELECT * FROM campaign_billing WHERE campaign_id=? FOR UPDATE',[id]);if(!b||!(b.payer_id===u.id||u.isAdmin))throw new AssetError(403,'Only the payer can cancel');
   if(b.state==='pending'&&!b.subscription_id){await db.query("UPDATE campaign_billing SET state='cancelled',checkout_url=NULL WHERE campaign_id=?",[id]);return;}
   if(b.subscription_id){await stopLegacyRenewal(b,providerMode(),mollie);await db.query('UPDATE subscription_shutdown SET completed_ms=? WHERE attempt_id=?',[Date.now(),b.attempt_id]);}
   await db.query("UPDATE campaign_billing SET state='cancelled' WHERE campaign_id=?",[id]);
  });
}
export function registerMollieWebhook(app:Express){
 const limit=rateLimit({windowMs:60000,limit:120,standardHeaders:true,legacyHeaders:false});
 app.post('/api/billing/mollie/webhook',limit,express.urlencoded({extended:false,limit:'4kb'}),route(async(req,res)=>{
  const id=z.string().regex(/^tr_[A-Za-z0-9]+$/).max(64).parse(req.body?.id);
  await applyPayment(id);res.status(200).send('OK');
 }));
}
export function registerCampaignPlans(app:Express,ctx:Ctx){
 const path='/api/campaigns/:id/plan';
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req);const c=await ctx.campaign(u,req.params.id);return {u,c};};
 const limit=rateLimit({windowMs:60000,limit:15,standardHeaders:true,legacyHeaders:false});
 app.get('/api/billing/mine',route(async(req,res)=>{
  const u=await ctx.requireUser(req);
  const rows=await pool.query('SELECT b.campaign_id AS campaignId,c.name AS campaignName,b.tier,b.state,b.paid_until AS paidUntil,b.attempt_id AS attemptId,w.status AS withdrawalStatus,w.requested_ms AS withdrawalAt,w.renewal_stopped AS renewalStopped,w.response AS withdrawalResponse,p.terms_text AS termsText,CASE WHEN sd.attempt_id IS NOT NULL AND sd.completed_ms IS NULL THEN TRUE ELSE FALSE END AS cancellationPending FROM campaign_billing b JOIN campaigns c ON c.id=b.campaign_id LEFT JOIN withdrawal_requests w ON w.attempt_id=b.attempt_id LEFT JOIN purchase_contracts p ON p.attempt_id=b.attempt_id LEFT JOIN subscription_shutdown sd ON sd.attempt_id=b.attempt_id WHERE b.payer_id=? ORDER BY c.name',[u.id]);
  res.json(rows.map((r:any)=>({...r,tier:requireStoredTier(r.tier)})));
 }));
 app.post('/api/billing/mine/:id/withdraw',limit,route(async(req,res)=>{
  const u=await ctx.requireUser(req),id=z.string().uuid().parse(req.params.id),b=z.object({confirm:z.literal(true)}).strict().parse(req.body);
  const result=await transaction(id,async db=>{
   const [row]=await db.query('SELECT * FROM campaign_billing WHERE campaign_id=? FOR UPDATE',[id]);if(!row||row.payer_id!==u.id)throw new AssetError(403,'Only the payer can withdraw');
   const [old]=await db.query('SELECT requested_ms,status FROM withdrawal_requests WHERE attempt_id=?',[row.attempt_id]);if(old)return {attemptId:row.attempt_id,requestedAt:Number(old.requested_ms),status:old.status};
   const now=Date.now();
   await db.query('INSERT INTO withdrawal_requests(attempt_id,campaign_id,payer_id,requested_ms) VALUES(?,?,?,?)',[row.attempt_id,id,u.id,now]);
   // Receipt is effective immediately in our system; provider cancellation is retried in the background.
   await db.query("UPDATE campaign_billing SET state='cancelled',paid_until=0,checkout_url=NULL WHERE campaign_id=?",[id]);
   await enqueueMail(db,'withdrawal-'+row.attempt_id,u.email,'Astronivar withdrawal received','Your withdrawal was received on '+new Date(now).toISOString()+'. Reference: '+row.attempt_id+'. Renewal will be stopped and any applicable refund reviewed. This acknowledgement does not require approval from Bendemen.');
   return {attemptId:row.attempt_id,requestedAt:now,status:'received'};
  });await ctx.notify(id);res.json(result);
 }));
 app.post('/api/billing/mine/:id/cancel',limit,route(async(req,res)=>{
  const u=await ctx.requireUser(req),id=z.string().uuid().parse(req.params.id);await cancelBilling(id,u);await ctx.notify(id);res.json({ok:true});
 }));

 app.post('/api/campaigns/join',limit,route(async(req,res)=>{
  const u=await ctx.requireUser(req),{code}=z.object({code:token}).strict().parse(req.body);
  const rows=await pool.query('SELECT campaign_id FROM campaign_settings WHERE invite_code=?',[code]);if(!rows.length)throw new AssetError(404,'Invalid invite code');
  const id=rows[0].campaign_id;
  await transaction(id,async db=>{
   const [s]=await db.query('SELECT invite_code FROM campaign_settings WHERE campaign_id=?',[id]);if(s?.invite_code!==code)throw new AssetError(404,'Invalid invite code');
   const [existing]=await db.query('SELECT role FROM campaign_members WHERE campaign_id=? AND user_id=?',[id,u.id]);
   if(existing)return;
   await validateMember(db,id,u.id,'player');
   await db.query("INSERT INTO campaign_members(campaign_id,user_id,role) VALUES(?,?,'player')",[id,u.id]);
  });
  await ctx.notify(id);res.json({id});
 }));
 app.get(path,route(async(req,res)=>{
  const {u,c}=await guard(req),p=await planState(pool,c.id);
  const [cc]=await pool.query('SELECT created_by FROM campaigns WHERE id=?',[c.id]),isOwner=cc.created_by===u.id||u.isAdmin;
  const member=p.members.some(m=>m.user_id===u.id),b=p.billing;
  const v:PlanView={tier:p.tier,mode:p.mode,aiAllowed:p.automatic,players:p.players,gms:p.gms,maxPlayers:Number.isFinite(accessRules(p.tier).players)?accessRules(p.tier).players:null,overLimit:!fits(p.tier,p.members,p.mode),owner:isOwner,member,billingEnabled:false,testMode:providerMode()==='test',...(isOwner&&p.settings?.invite_code?{inviteCode:p.settings.invite_code}:{}),...(b?{billing:{tier:requireStoredTier(b.tier),state:b.state,paidUntil:Number(b.paid_until),canCancel:b.payer_id===u.id||u.isAdmin,canResume:false}}:{})};
  res.json(v);
 }));
 app.post(path+'/invite',route(async(req,res)=>{
  const {u,c}=await guard(req),code=randomBytes(24).toString('hex');
  await transaction(c.id,async db=>{if(!await owner(db,c.id,u))throw new AssetError(403,'Campaign owner required');await db.query('INSERT INTO campaign_settings(campaign_id,invite_code) VALUES(?,?) ON DUPLICATE KEY UPDATE invite_code=VALUES(invite_code)',[c.id,code]);});
  res.json({code});
 }));
 app.put(path+'/mode',route(async(req,res)=>{
  const {u,c}=await guard(req),{mode}=z.object({mode:z.enum(['manual','automatic'])}).strict().parse(req.body);
  await transaction(c.id,async db=>{
   if(!await owner(db,c.id,u))throw new AssetError(403,'Campaign owner required');
   const p=await planState(db,c.id);
   if(mode==='automatic'&&(!accessRules(p.tier).ai||!fits(p.tier,p.members,mode)))throw new AssetError(403,'Automatic mode requires a valid campaign and game master arrangement');
   if(mode==='manual'&&p.gms!==1)throw new AssetError(409,'Manual mode requires exactly one GM');
   await db.query('INSERT INTO campaign_settings(campaign_id,mode) VALUES(?,?) ON DUPLICATE KEY UPDATE mode=VALUES(mode)',[c.id,mode]);
   if(mode==='manual'){
    await db.query('DELETE FROM galaxy_player_mode WHERE campaign_id=?',[c.id]);
    // Pause rather than delete the existing voting round.
    const [r]=await db.query('SELECT payload FROM galaxy_cycles WHERE campaign_id=?',[c.id]);
    if(r){const s=typeof r.payload==='string'?JSON.parse(r.payload):r.payload;if(s.due){s.remaining=Math.max(0,s.due-Date.now());s.due=null;s.ai=false;await db.query('UPDATE galaxy_cycles SET due_ms=NULL,payload=? WHERE campaign_id=?',[JSON.stringify(s),c.id]);}}
   }
  });await ctx.notify(c.id);res.json({ok:true});
 }));
 app.post(path+'/checkout',limit,route(async(req,_res)=>{
  await guard(req);throw new AssetError(410,'Campaign subscriptions are discontinued; all gameplay is free');
 }));
 app.post(path+'/cancel',limit,route(async(req,res)=>{
  const {u,c}=await guard(req);await cancelBilling(c.id,u);await ctx.notify(c.id);res.json({ok:true});
 }));
 app.post(path+'/refresh',limit,route(async(req,res)=>{
  const {u,c}=await guard(req),p=await planState(pool,c.id);
  if(p.billing?.payer_id!==u.id&&!u.isAdmin)throw new AssetError(403,'Payer required');
  if(p.billing?.first_payment_id)await applyPayment(p.billing.first_payment_id);
  const current=(await planState(pool,c.id)).billing;
  if(current?.subscription_id){
   const list=await mollie('/customers/'+current.customer_id+'/subscriptions/'+current.subscription_id+'/payments?limit=12');
   const payments=Array.isArray(list?._embedded?.payments)?list._embedded.payments:[];
   for(const payment of payments.reverse())if(typeof payment.id==='string'&&/^tr_[A-Za-z0-9]+$/.test(payment.id))await applyPayment(payment.id);
  }
  await ctx.notify(c.id);res.json({ok:true});
 }));
}

export function startWithdrawalQueue(){
 let busy=false;const tick=async()=>{if(busy)return;busy=true;try{
 const rows=await pool.query("SELECT attempt_id,campaign_id FROM withdrawal_requests WHERE renewal_stopped=FALSE ORDER BY requested_ms LIMIT 25");
 for(const r of rows)try{await transaction(r.campaign_id,async db=>{
  const [w]=await db.query('SELECT * FROM withdrawal_requests WHERE attempt_id=? FOR UPDATE',[r.attempt_id]);if(!w||w.renewal_stopped)return;
  const [b]=await db.query('SELECT * FROM campaign_billing WHERE campaign_id=? AND attempt_id=? FOR UPDATE',[r.campaign_id,r.attempt_id]);if(!b)throw Error('Missing billing record; manual review required');
  if(b.first_payment_id&&!b.subscription_id){if(b.provider_mode!==providerMode())throw Error('Payment provider mismatch');const payment=await mollie('/payments/'+b.first_payment_id);if(!['paid','failed','expired','canceled'].includes(payment.status))return;}
  if(b.subscription_id){if(b.provider_mode!==providerMode())throw Error('Payment provider mismatch');const path='/customers/'+b.customer_id+'/subscriptions/'+b.subscription_id;const sub=await mollie(path);if(!['canceled','completed'].includes(sub.status))await mollie(path,'DELETE');}
  await db.query("UPDATE withdrawal_requests SET renewal_stopped=TRUE,status=IF(status='received','review',status) WHERE attempt_id=?",[r.attempt_id]);
 });}catch(e){console.error('Withdrawal provider cancellation pending',r.attempt_id,e instanceof Error?e.message:'Unknown error');}
 }catch(e){console.error('Withdrawal queue failed',e);}finally{busy=false;}};
 void tick();setInterval(()=>void tick(),60000).unref();
}
