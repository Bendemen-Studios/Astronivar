import {rulebookFiles,rulebookLanguage,readRulebook,rulebookAvailability} from './rulebooks.js';
import express,{type Express,type Request,type Response,type NextFunction} from 'express';
import rateLimit from 'express-rate-limit';
import {z} from 'zod';
import {pool} from './db.js';
import {billingEnabled,mollie,providerMode,checkoutUrl} from './mollie.js';
import {AssetError} from './asset-rules.js';
import {enqueueMail,mailReady} from './legal-mail.js';
import {licenseVersion,licenseTermsText,licenseAmount,grossCents,licenseNames,coreAssetPack,commercialTiers,isIndie,qualifiesForIndie,indieRevenueCapCents,indieTeamCap,type CommercialTier} from '../shared/ip-licenses.js';
import {nextYear,anniversaryDate,paymentState,commercialActive,subscriptionMatches,indieEligible,blocksCheckout} from './ip-license-rules.js';
import type {User} from '../shared/model.js';
import type {PoolConnection} from 'mariadb';
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
const limiter=(limit:number)=>rateLimit({windowMs:60000,limit,standardHeaders:true,legacyHeaders:false});
const origin=()=>process.env.APP_ORIGIN!.replace(/\/$/,'');
const enabled=()=>billingEnabled()&&(providerMode()==='test'||(process.env.MOLLIE_ENABLE_IP_LICENSES==='true'&&mailReady()));
const uuid=z.string().uuid();
const input=z.object({id:uuid,tier:z.enum(commercialTiers),termsVersion:z.literal(licenseVersion),accepted:z.literal(true),adultConfirmed:z.literal(true),businessConfirmed:z.literal(true),renewalConfirmed:z.literal(true),company:z.string().trim().min(2).max(160),address:z.string().trim().min(10).max(255),kvk:z.string().regex(/^\d{8}$/),vat:z.string().trim().toUpperCase().regex(/^NL\d{9}B\d{2}$/),indieConfirmed:z.literal(true).optional(),indieTeamSize:z.number().int().optional(),indieRevenueCents:z.number().int().optional()}).strict().superRefine((b,ctx)=>{
 if(isIndie(b.tier)&&(!b.indieConfirmed||!qualifiesForIndie(b.indieTeamSize,b.indieRevenueCents)))ctx.addIssue({code:z.ZodIssueCode.custom,path:['indieConfirmed'],message:'Indie eligibility requires confirmation, 1–5 team members and at most EUR 5,000 revenue'});
 if(!isIndie(b.tier)&&(b.indieConfirmed!==undefined||b.indieTeamSize!==undefined||b.indieRevenueCents!==undefined))ctx.addIssue({code:z.ZodIssueCode.custom,message:'Indie declaration is only valid for Indie licenses'});
});
async function tx<T>(fn:(db:PoolConnection)=>Promise<T>){const db=await pool.getConnection();try{await db.beginTransaction();const result=await fn(db);await db.commit();return result;}catch(e){await db.rollback();throw e;}finally{db.release();}}
const pathFor=(r:any)=>'/customers/'+r.customer_id+'/subscriptions';
const validId=(id:unknown,prefix:string)=>typeof id==='string'&&new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(id);
async function recoverSubscription(db:PoolConnection,r:any){
 if(r.subscription_id||!r.customer_id)return;
 const list=await mollie(pathFor(r));
 const matches=(list?._embedded?.subscriptions||[]).filter((s:any)=>subscriptionMatches(s,r));
 if(matches.length>1)throw Error('Multiple matching subscriptions; manual review required');
 if(matches.length===1){const s=matches[0];if(!validId(s.id,'sub_'))throw Error('Invalid subscription');r.subscription_id=s.id;await db.query('UPDATE ip_commercial_licenses SET subscription_id=? WHERE id=?',[s.id,r.id]);}
}
async function applyPayment(paymentId:string){
 const p=await mollie('/payments/'+encodeURIComponent(paymentId));
 const id=uuid.safeParse(p.metadata?.astronivarLicense);if(!id.success||p.id!==paymentId)return;
 await tx(async db=>{
  const [r]=await db.query('SELECT * FROM ip_commercial_licenses WHERE id=? FOR UPDATE',[id.data]);if(!r||r.provider_mode!==providerMode())return;
  if(!r.payment_id&&p.sequenceType==='first'&&p.customerId===r.customer_id&&p.amount?.value===licenseAmount(r.tier).value&&p.amount?.currency==='EUR'&&p.mode===r.provider_mode){r.payment_id=p.id;await db.query('UPDATE ip_commercial_licenses SET payment_id=? WHERE id=?',[p.id,r.id]);}
  if(p.sequenceType==='recurring'&&!r.subscription_id)await recoverSubscription(db,r);
  const state=paymentState(p,r,providerMode());if(!state)return;
  const [previous]=await db.query('SELECT * FROM ip_license_payments WHERE payment_id=?',[p.id]);
  if(previous&&(['refunded','charged_back'].includes(previous.status)||previous.status==='paid'&&!['refunded','charged_back','paid'].includes(state)))return;
  const paid=state==='paid'?Date.parse(p.paidAt):null;
  await db.query('INSERT INTO ip_license_payments(payment_id,license_id,status,paid_ms) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE status=VALUES(status),paid_ms=COALESCE(VALUES(paid_ms),paid_ms)',[p.id,r.id,state,paid]);
  if(p.sequenceType==='first')await db.query('UPDATE ip_commercial_licenses SET first_status=? WHERE id=?',[state,r.id]);
  if(state==='refunded'||state==='charged_back')await db.query('UPDATE ip_commercial_licenses SET revoked=TRUE,canceled_requested=TRUE,next_check_ms=0 WHERE id=?',[r.id]);
  if(paid!==null){
   await db.query('UPDATE ip_commercial_licenses SET paid_until_ms=GREATEST(paid_until_ms,?),next_check_ms=0 WHERE id=?',[nextYear(paid),r.id]);
   if(r.provider_mode==='live')await enqueueMail(db,'ip-license-paid:'+p.id,r.email,'Astronivar commercial license payment','Payment confirmed: '+licenseNames[r.tier as CommercialTier]+' EUR '+licenseAmount(r.tier).value+' incl. VAT.\nReference: '+r.id+' / '+p.id+'\nPaid rights until '+new Date(nextYear(paid)).toISOString()+' unless revoked. Manage renewal at '+origin()+'/licenses. For your VAT invoice contact info@bendemen.nl.\n\nAccepted terms:\n'+r.terms_text);
  }
 });
}
async function reconcile(id:string){
 await tx(async db=>{
  const [r]=await db.query('SELECT l.*,s.state AS account_state FROM ip_commercial_licenses l LEFT JOIN user_safety s ON s.user_id=l.user_id WHERE l.id=? FOR UPDATE',[id]);
  if(!r||r.provider_mode!==providerMode())return;
  if(r.account_state==='erased'||!r.account_state||!indieEligible(r)){r.canceled_requested=true;await db.query('UPDATE ip_commercial_licenses SET canceled_requested=TRUE WHERE id=?',[id]);}
  if(r.canceled_requested&&!r.renewal_stopped){
   if(r.customer_id&&!r.payment_id){
    const list=await mollie('/customers/'+r.customer_id+'/payments');
    const p=(list?._embedded?.payments||[]).find((p:any)=>p.metadata?.astronivarLicense===r.id&&p.sequenceType==='first');
    if(p){r.payment_id=p.id;const state=paymentState(p,r,providerMode());if(!state||!validId(p.id,'tr_'))throw Error('Payment recovery mismatch');await db.query('UPDATE ip_commercial_licenses SET payment_id=?,first_status=? WHERE id=?',[p.id,state,r.id]);}
   }
   await recoverSubscription(db,r);
   if(r.subscription_id){const path=pathFor(r)+'/'+r.subscription_id;const current=await mollie(path);if(!subscriptionMatches(current,r)||current.id!==r.subscription_id)throw Error('Subscription mismatch');
    if(!['canceled','completed'].includes(current.status)){const stopped=await mollie(path,'DELETE');if(!subscriptionMatches(stopped,r)||stopped.id!==r.subscription_id||stopped.status!=='canceled')throw Error('Cancellation not confirmed');}
   }
   await db.query("UPDATE ip_commercial_licenses SET renewal_stopped=TRUE,first_status=IF(payment_id IS NULL AND first_status='creating','canceled',first_status) WHERE id=?",[id]);return;
  }
  if(r.canceled_requested||r.revoked||r.first_status!=='paid')return;
  if(!r.subscription_id){
   await recoverSubscription(db,r);
   if(!r.subscription_id){
    const [first]=await db.query('SELECT paid_ms FROM ip_license_payments WHERE payment_id=? AND status=\'paid\'',[r.payment_id]);if(!first||!first.paid_ms||Number(r.paid_until_ms)<=Date.now())return;
    const s=await mollie(pathFor(r),'POST',{amount:licenseAmount(r.tier),interval:'12 months',startDate:anniversaryDate(Number(first.paid_ms)),description:'Astronivar '+licenseNames[r.tier as CommercialTier],webhookUrl:origin()+'/api/licenses/webhook',metadata:{astronivarLicense:r.id}},r.id+'-annual');
    if(!subscriptionMatches(s,r)||!validId(s.id,'sub_'))throw Error('Invalid recurring subscription');
    r.subscription_id=s.id;await db.query('UPDATE ip_commercial_licenses SET subscription_id=? WHERE id=?',[s.id,id]);
   }
  }
  const current=await mollie(pathFor(r)+'/'+r.subscription_id);
  if(!subscriptionMatches(current,r)||current.id!==r.subscription_id)throw Error('Subscription mismatch');
  if(['canceled','completed'].includes(current.status)){await db.query('UPDATE ip_commercial_licenses SET renewal_stopped=TRUE,canceled_requested=TRUE WHERE id=?',[id]);return;}
  if(r.provider_mode==='live'&&current.nextPaymentDate){const date=Date.parse(current.nextPaymentDate+'T00:00:00Z');if(date-Date.now()<=30*86400000&&date>Date.now())await enqueueMail(db,'ip-license-renewal:'+r.id+':'+current.nextPaymentDate,r.email,'Astronivar annual license renewal','Your license will renew on '+current.nextPaymentDate+' for EUR '+licenseAmount(r.tier).value+' including VAT. Cancel before the renewal at '+origin()+'/licenses.'+(isIndie(r.tier)?' Verify you still meet the Indie turnover and team limits. If no longer eligible, report this and upgrade on the licenses page before further commercial use.':''));}
 });
}
export function registerIpLicenseWebhook(app:Express){
 app.post('/api/licenses/webhook',limiter(120),express.urlencoded({extended:false,limit:'4kb'}),route(async(req,res)=>{const id=z.string().regex(/^tr_[A-Za-z0-9]+$/).max(64).parse(req.body?.id);await applyPayment(id);res.send('OK');}));
}
async function downloadGrant(userId:string){
 const [free]=await pool.query('SELECT accepted_ms,terms_version,terms_text FROM ip_free_licenses WHERE user_id=? ORDER BY accepted_ms DESC LIMIT 1',[userId]);
 const rows=await pool.query('SELECT * FROM ip_commercial_licenses WHERE user_id=?',[userId]);
 const paid=rows.find((r:any)=>commercialActive(r));
 if(!free&&!paid)throw new AssetError(403,'An accepted license is required');
 return paid?{tier:paid.tier,reference:paid.id,validUntil:new Date(Number(paid.paid_until_ms)).toISOString(),termsVersion:paid.terms_version,terms:paid.terms_text}:{tier:'free',termsVersion:free.terms_version,terms:free.terms_text};
}
export function registerIpLicenseRoutes(app:Express,requireUser:(req:Request)=>Promise<User>){
 app.get('/api/licenses/config',(_req,res)=>res.json({enabled:enabled(),testMode:providerMode()==='test',indieRevenueCapCents,indieTeamCap}));
 app.get('/api/licenses/admin',route(async(req,res)=>{
  const u=await requireUser(req);if(!u.isAdmin)throw new AssetError(403,'Administrator required');
  const contracts=await pool.query('SELECT id,user_id,tier,terms_version,accepted_ms,company,billing_address,kvk,vat_number,email,amount_cents,provider_mode,customer_id,payment_id,subscription_id,first_status,paid_until_ms,canceled_requested,renewal_stopped,revoked,indie_confirmed_ms,indie_team_size,indie_revenue_cents,indie_ineligible_ms FROM ip_commercial_licenses ORDER BY accepted_ms DESC');
  const payments=await pool.query('SELECT payment_id,license_id,status,paid_ms FROM ip_license_payments ORDER BY paid_ms DESC');
  res.attachment('astronivar-license-administration.json').json({contracts,payments});
 }));
 app.get('/api/licenses/me',route(async(req,res)=>{
  const u=await requireUser(req);
  const [free]=await pool.query('SELECT accepted_ms,terms_version,terms_text FROM ip_free_licenses WHERE user_id=? ORDER BY accepted_ms DESC LIMIT 1',[u.id]);
  const rows=await pool.query('SELECT id,tier,provider_mode,first_status,paid_until_ms,canceled_requested,renewal_stopped,revoked,subscription_id,checkout_url,indie_confirmed_ms,indie_team_size,indie_revenue_cents,indie_ineligible_ms FROM ip_commercial_licenses WHERE user_id=? ORDER BY accepted_ms DESC',[u.id]);
  res.set('Cache-Control','private, no-store');res.json({free:!!free,rulebooks:await rulebookAvailability(),commercial:rows.map((r:any)=>({id:r.id,tier:r.tier,testMode:r.provider_mode==='test',status:r.first_status,paidUntil:Number(r.paid_until_ms),active:commercialActive(r),cancelRequested:!!r.canceled_requested,renewalStopped:!!r.renewal_stopped,renewalSet:!!r.subscription_id,revoked:!!r.revoked,indieIneligible:!!r.indie_ineligible_ms,checkoutUrl:r.checkout_url&&!r.canceled_requested&&['open','pending','authorized'].includes(r.first_status)?checkoutUrl(r.checkout_url):undefined}))});
 }));
 app.post('/api/licenses/free',limiter(10),route(async(req,res)=>{
  const u=await requireUser(req);z.object({termsVersion:z.literal(licenseVersion),accepted:z.literal(true)}).strict().parse(req.body);
  await pool.query('INSERT IGNORE INTO ip_free_licenses(user_id,terms_version,accepted_ms,terms_text) VALUES(?,?,?,?)',[u.id,licenseVersion,Date.now(),licenseTermsText]);res.json({ok:true});
 }));
 app.get('/api/licenses/download',limiter(20),route(async(req,res)=>{
  const u=await requireUser(req);const grant=await downloadGrant(u.id);
  res.set('Cache-Control','private, no-store');res.attachment('astronivar-core-assets.json').json({...coreAssetPack,grant});
 }));
 app.get('/api/licenses/rulebook/:language',limiter(20),route(async(req,res)=>{
  const u=await requireUser(req);await downloadGrant(u.id);
  const lang=rulebookLanguage(req.params.language),bytes=await readRulebook(lang);
  res.set('Cache-Control','private, no-store');res.set('X-Content-Type-Options','nosniff');
  res.attachment(rulebookFiles[lang]).type('application/pdf').send(bytes);
 }));
 app.post('/api/licenses/checkout',limiter(6),route(async(req,res)=>{
  const u=await requireUser(req),b=input.parse(req.body);if(!enabled())throw new AssetError(503,'Commercial licensing checkout is not enabled');
  await tx(async db=>{
   await db.query('SELECT id FROM users WHERE id=? FOR UPDATE',[u.id]);
   const rows=await db.query('SELECT * FROM ip_commercial_licenses WHERE user_id=? AND provider_mode=? ORDER BY accepted_ms DESC',[u.id,providerMode()]);
   const existing=rows.find((r:any)=>r.id===b.id);
   if(existing){if(existing.tier!==b.tier||existing.company!==b.company||existing.billing_address!==b.address||existing.kvk!==b.kvk||existing.vat_number!==b.vat||isIndie(b.tier)&&(Number(existing.indie_team_size)!==b.indieTeamSize||Number(existing.indie_revenue_cents)!==b.indieRevenueCents)||existing.canceled_requested||!['creating','open','pending','authorized'].includes(existing.first_status))throw new AssetError(409,'This checkout cannot be reused');return;}
   if(rows.some((r:any)=>blocksCheckout(r,b.tier)))throw new AssetError(409,'Manage your existing license or pending checkout first');
   if(isIndie(b.tier)){const [disqualified]=await db.query('SELECT id FROM ip_commercial_licenses WHERE kvk=? AND provider_mode=? AND indie_ineligible_ms IS NOT NULL LIMIT 1',[b.kvk,providerMode()]);if(disqualified)throw new AssetError(409,'This business must choose a standard license; contact Bendemen for eligibility review');}
   await db.query('INSERT INTO ip_commercial_licenses(id,user_id,tier,terms_version,terms_text,accepted_ms,company,billing_address,kvk,vat_number,email,amount_cents,provider_mode,indie_team_size,indie_revenue_cents,indie_confirmed_ms) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[b.id,u.id,b.tier,licenseVersion,licenseTermsText,Date.now(),b.company,b.address,b.kvk,b.vat,u.email,grossCents(b.tier),providerMode(),b.indieTeamSize??null,b.indieRevenueCents??null,isIndie(b.tier)?Date.now():null]);
  });
  const url=await tx(async db=>{
   const [r]=await db.query('SELECT * FROM ip_commercial_licenses WHERE id=? AND user_id=? FOR UPDATE',[b.id,u.id]);
   if(!r||r.canceled_requested||!indieEligible(r)||!['creating','open','pending','authorized'].includes(r.first_status))throw new AssetError(409,'Checkout not available');
   if(r.checkout_url&&r.payment_id)return checkoutUrl(r.checkout_url);
   if(!r.customer_id){
    const c=await mollie('/customers','POST',{name:r.company,email:r.email,metadata:{astronivarLicense:r.id}},r.id+'-customer');if(c.mode!==r.provider_mode||!validId(c.id,'cst_'))throw Error('Customer mismatch');
    r.customer_id=c.id;await db.query('UPDATE ip_commercial_licenses SET customer_id=? WHERE id=?',[c.id,r.id]);
   }
   return r.customer_id as string;
  });
  if(url.startsWith('https://')){res.json({checkoutUrl:url});return;}
  const redirect=await tx(async db=>{
   const [r]=await db.query('SELECT * FROM ip_commercial_licenses WHERE id=? AND user_id=? FOR UPDATE',[b.id,u.id]);if(!r||r.canceled_requested||!indieEligible(r)||!['creating','open','pending','authorized'].includes(r.first_status))throw new AssetError(409,'Checkout not available');
   if(r.checkout_url&&r.payment_id)return checkoutUrl(r.checkout_url);
   const list=await mollie('/customers/'+r.customer_id+'/payments');
   const found=(list?._embedded?.payments||[]).find((p:any)=>p.metadata?.astronivarLicense===r.id&&p.sequenceType==='first');
   const p=found||await mollie('/payments','POST',{amount:licenseAmount(r.tier),customerId:r.customer_id,sequenceType:'first',description:'Astronivar '+licenseNames[b.tier],redirectUrl:origin()+'/licenses',webhookUrl:origin()+'/api/licenses/webhook',metadata:{astronivarLicense:r.id}},r.id+'-first');
   r.payment_id=p.id;if(!validId(p.id,'tr_')||!paymentState(p,r,providerMode()))throw Error('Payment mismatch');
   if(!['open','pending','authorized'].includes(p.status)){await db.query('UPDATE ip_commercial_licenses SET payment_id=?,first_status=? WHERE id=?',[p.id,p.status,r.id]);return null;}
   const checkout=checkoutUrl(p._links?.checkout?.href);
   await db.query('UPDATE ip_commercial_licenses SET payment_id=?,checkout_url=?,first_status=? WHERE id=?',[p.id,checkout,p.status,r.id]);return checkout;
  });
  if(!redirect)throw new AssetError(409,'Payment already processed; refresh license status');res.json({checkoutUrl:redirect});
 }));
 app.post('/api/licenses/:id/indie-ineligible',limiter(10),route(async(req,res)=>{
  const u=await requireUser(req),id=uuid.parse(req.params.id);z.object({confirmed:z.literal(true)}).strict().parse(req.body);
  await tx(async db=>{const [r]=await db.query('SELECT * FROM ip_commercial_licenses WHERE id=? AND user_id=? FOR UPDATE',[id,u.id]);if(!r||!isIndie(r.tier))throw new AssetError(404,'Indie license not found');await db.query('UPDATE ip_commercial_licenses SET indie_ineligible_ms=COALESCE(indie_ineligible_ms,?),canceled_requested=TRUE,next_check_ms=0 WHERE id=?',[Date.now(),id]);});
  try{await reconcile(id);}catch{/* durable worker retries */}res.json({ok:true});
 }));
 app.post('/api/licenses/:id/cancel',limiter(10),route(async(req,res)=>{
  const u=await requireUser(req),id=uuid.parse(req.params.id);const r=await pool.query('UPDATE ip_commercial_licenses SET canceled_requested=TRUE,next_check_ms=0 WHERE id=? AND user_id=?',[id,u.id]);if(!r.affectedRows){const [row]=await pool.query('SELECT id FROM ip_commercial_licenses WHERE id=? AND user_id=?',[id,u.id]);if(!row)throw new AssetError(404,'License not found');}try{await reconcile(id);}catch{/* durable worker retries */}res.json({ok:true});
 }));
}
export function startIpLicenses(){
 let busy=false;
 const tick=async()=>{if(busy)return;busy=true;try{
 const rows=await pool.query('SELECT id,payment_id,customer_id,subscription_id,canceled_requested FROM ip_commercial_licenses WHERE provider_mode=? AND next_check_ms<=? AND (renewal_stopped=FALSE OR paid_until_ms>UNIX_TIMESTAMP()*1000 OR first_status IN (\'creating\',\'open\',\'pending\',\'authorized\')) ORDER BY next_check_ms LIMIT 20',[providerMode(),Date.now()]);
 for(const r of rows){try{if(r.canceled_requested)await reconcile(r.id);if(r.payment_id)await applyPayment(r.payment_id);if(r.subscription_id&&r.customer_id){const recent=await mollie('/customers/'+r.customer_id+'/subscriptions/'+r.subscription_id+'/payments?limit=10');for(const p of recent?._embedded?.payments||[])if(validId(p.id,'tr_'))await applyPayment(p.id);}await reconcile(r.id);await pool.query('UPDATE ip_commercial_licenses SET next_check_ms=? WHERE id=?',[Date.now()+3600000,r.id]);}catch(e){await pool.query('UPDATE ip_commercial_licenses SET next_check_ms=? WHERE id=?',[Date.now()+60000,r.id]);console.warn('IP license reconciliation pending',r.id,e instanceof Error?e.message:'Unknown error');}}
 }catch(e){console.error('IP license worker failed',e);}finally{busy=false;}};
 void tick();setInterval(()=>void tick(),60000).unref();
}
