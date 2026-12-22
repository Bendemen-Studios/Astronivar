import express,{type Express,type Request,type Response,type NextFunction} from 'express';
import rateLimit from 'express-rate-limit';
import {z} from 'zod';
import {pool} from './db.js';
import {billingEnabled,mollie,providerMode,checkoutUrl} from './mollie.js';
import {AssetError} from './asset-rules.js';
import {DONATION_MIN_CENTS,DONATION_MAX_CENTS,donationAmount,donationStatus} from '../shared/donations.js';
import type {User} from '../shared/model.js';
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
const uuid=z.string().uuid();
const limiter=(limit:number)=>rateLimit({windowMs:60000,limit,standardHeaders:true,legacyHeaders:false});
const origin=()=>process.env.APP_ORIGIN!;
async function applyDonation(paymentId:string){
 const payment=await mollie('/payments/'+encodeURIComponent(paymentId));
 const id=uuid.safeParse(payment.metadata?.astronivarDonation);if(!id.success)return;
 const [row]=await pool.query('SELECT * FROM donations WHERE id=?',[id.data]);if(!row||row.provider_mode!==providerMode())return;
 const status=donationStatus(payment,row);if(status===null)return;
 await pool.query("UPDATE donations SET payment_id=?,status=CASE WHEN status IN ('charged_back','refunded') THEN status WHEN status='partially_refunded' AND ? NOT IN ('refunded','charged_back') THEN status WHEN status='paid' AND ? IN ('creating','open','pending','authorized','failed','expired','canceled') THEN status ELSE ? END WHERE id=? AND (payment_id IS NULL OR payment_id=?)",[payment.id,status,status,status,row.id,payment.id]);
}
export function registerDonationWebhook(app:Express){
 app.post('/api/donations/webhook',limiter(120),express.urlencoded({extended:false,limit:'4kb'}),route(async(req,res)=>{
  const id=z.string().regex(/^tr_[A-Za-z0-9]+$/).max(64).parse(req.body?.id);
  await applyDonation(id);res.status(200).send('OK');
 }));
}
export function registerDonationRoutes(app:Express,requireUser:(req:Request)=>Promise<User>){
 app.get('/api/donations/config',(_req,res)=>res.json({enabled:billingEnabled(),testMode:providerMode()==='test'}));
 app.post('/api/donations/checkout',limiter(8),route(async(req,res)=>{
  const input=z.object({id:uuid,amountCents:z.number().int().min(DONATION_MIN_CENTS).max(DONATION_MAX_CENTS),adultConfirmed:z.literal(true)}).strict().parse(req.body);
  if(!billingEnabled())throw new AssetError(503,'Donations are not configured');
  // Persist the opaque client-generated attempt ID before making external calls; retries reuse the same idempotency key.
  await pool.query('INSERT IGNORE INTO donations(id,amount_cents,provider_mode) VALUES(?,?,?)',[input.id,input.amountCents,providerMode()]);
  const [row]=await pool.query('SELECT * FROM donations WHERE id=?',[input.id]);
  if(!row||row.amount_cents!==input.amountCents||row.provider_mode!==providerMode())throw new AssetError(409,'Donation attempt changed');
  if(row.payment_id){
   if(row.checkout_url&&['open','pending','creating'].includes(row.status)) {res.json({checkoutUrl:checkoutUrl(row.checkout_url)});return;}
   throw new AssetError(409,'This donation attempt has already been processed');
  }
  const redirectUrl=origin().replace(/\/$/,'')+'/donate?ref='+encodeURIComponent(input.id);
  const payment=await mollie('/payments','POST',{amount:donationAmount(input.amountCents),description:'Astronivar voluntary support',sequenceType:'oneoff',redirectUrl,webhookUrl:origin().replace(/\/$/,'')+'/api/donations/webhook',metadata:{astronivarDonation:input.id}},input.id+'-donation');
  const status=donationStatus(payment,row);if(status===null)throw new AssetError(502,'Invalid donation payment response');
  const url=checkoutUrl(payment._links?.checkout?.href);
  await pool.query("UPDATE donations SET payment_id=?,checkout_url=?,status=IF(status='creating',?,status) WHERE id=? AND (payment_id IS NULL OR payment_id=?)",[payment.id,url,status,input.id,payment.id]);
  res.json({checkoutUrl:url});
 }));
 app.get('/api/donations/status/:id',limiter(30),route(async(req,res)=>{
  const id=uuid.parse(req.params.id);let [row]=await pool.query('SELECT * FROM donations WHERE id=?',[id]);if(!row)throw new AssetError(404,'Donation not found');
  if(row.payment_id&&row.provider_mode===providerMode()&&['open','pending','authorized','creating'].includes(row.status)){
   try{await applyDonation(row.payment_id);[row]=await pool.query('SELECT * FROM donations WHERE id=?',[id]);}catch{/* webhooks and later poll may confirm */}
  }
  res.json({status:row.status,amountCents:row.amount_cents,testMode:row.provider_mode==='test'});
 }));
 app.get('/api/donations/admin',route(async(req,res)=>{
  const u=await requireUser(req);if(!u.isAdmin)throw new AssetError(403,'Administrator required');
  const totals=await pool.query("SELECT provider_mode AS mode,status,COUNT(*) AS count,SUM(amount_cents) AS cents FROM donations GROUP BY provider_mode,status");
  const [shutdown]=await pool.query('SELECT COUNT(*) AS pending FROM subscription_shutdown WHERE completed_ms IS NULL');
  res.json({totals,pendingCancellations:Number(shutdown.pending)});
 }));
}
