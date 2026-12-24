import {pool} from './db.js';
import {transaction} from './asset-routes.js';
import {AssetError} from './asset-rules.js';
import {mollie,providerMode} from './mollie.js';
import type {User} from '../shared/model.js';

import {deletionState} from './campaign-deletion-rules.js';
export async function deletionStatus(id:string,u:User){
 const [c]=await pool.query('SELECT created_by FROM campaigns WHERE id=?',[id]);
 if(!c)throw new AssetError(404,'Campaign not found');
 const [queued]=await pool.query('SELECT campaign_id FROM campaign_deletion_queue WHERE campaign_id=?',[id]);
 const [billing]=await pool.query('SELECT state,renewal_allowed,paid_until FROM campaign_billing WHERE campaign_id=?',[id]);
 return {allowed:u.isAdmin||c.created_by===u.id,queued:!!queued,state:deletionState(billing,Date.now()),paidUntil:Number(billing?.paid_until||0)};
}
async function remove(id:string,u?:User,confirmation?:string){
 return transaction(id,async db=>{
  const [c]=await db.query('SELECT name,created_by FROM campaigns WHERE id=? FOR UPDATE',[id]);
  if(u&&!(u.isAdmin||u.id===c.created_by))throw new AssetError(403,'Campaign owner required');
  if(u&&confirmation!==c.name)throw new AssetError(400,'Enter the exact campaign name to confirm deletion');
  const [queued]=await db.query('SELECT campaign_id FROM campaign_deletion_queue WHERE campaign_id=?',[id]);
  if(!u&&!queued)return {deleted:false,scheduled:false};
  const [b]=await db.query('SELECT * FROM campaign_billing WHERE campaign_id=? FOR UPDATE',[id]);
  const state=deletionState(b,Date.now());
  if(state==='cancel-first')throw new AssetError(409,'Cancel the subscription or pending checkout before deleting this campaign');
  const [shutdown]=await db.query('SELECT attempt_id FROM subscription_shutdown WHERE campaign_id=? AND completed_ms IS NULL',[id]);
  const [withdrawal]=await db.query("SELECT attempt_id FROM withdrawal_requests WHERE campaign_id=? AND (status IN ('received','review') OR renewal_stopped=FALSE)",[id]);
  if(shutdown||withdrawal)throw new AssetError(409,'Payment cancellation or withdrawal is still being processed');
  // A cancelled checkout can still settle; confirm it is terminal or recorded.
  if(b?.first_payment_id){
   const [recorded]=await db.query('SELECT payment_id FROM campaign_payments WHERE payment_id=?',[b.first_payment_id]);
   if(!recorded){
    if(b.provider_mode!==providerMode())throw new AssetError(409,'Payment provider review required');
    const p=await mollie('/payments/'+b.first_payment_id);
    if(p.id!==b.first_payment_id||p.mode!==b.provider_mode||!['failed','expired','canceled'].includes(p.status))throw new AssetError(409,'Refresh the previous checkout before deleting');
   }
  }
  if(b?.subscription_id){
   if(b.provider_mode!==providerMode())throw new AssetError(409,'Payment provider review required');
   const sub=await mollie('/customers/'+b.customer_id+'/subscriptions/'+b.subscription_id);
   if(sub.id!==b.subscription_id||sub.mode!==b.provider_mode||!['canceled','completed'].includes(sub.status))throw new AssetError(409,'Subscription cancellation is not confirmed');
  }
  if(state==='scheduled'){
   if(u)await db.query('INSERT IGNORE INTO campaign_deletion_queue(campaign_id,requested_by,requested_ms) VALUES(?,?,?)',[id,u.id,Date.now()]);
   return {deleted:false,scheduled:true,paidUntil:Number(b.paid_until)};
  }
  const evidence:Record<string,unknown>={};
  for(const table of ['campaign_billing','campaign_payments','purchase_contracts','withdrawal_requests'] as const){
   const rows=await db.query('SELECT * FROM '+table+' WHERE campaign_id=?',[id]);
   if(rows.length)evidence[table]=rows;
  }
  if(Object.keys(evidence).length)await db.query('INSERT INTO campaign_financial_archive(campaign_id,deleted_ms,evidence) VALUES(?,?,?)',[id,Date.now(),JSON.stringify(evidence,(_k,v)=>typeof v==='bigint'?v.toString():v)]);
  await db.query('DELETE FROM campaigns WHERE id=?',[id]);
  return {deleted:true,scheduled:false};
 });
}
export const deleteCampaign=(id:string,u:User,confirmation:string)=>remove(id,u,confirmation);
export async function cancelDeletion(id:string,u:User){
 await transaction(id,async db=>{
  const [c]=await db.query('SELECT created_by FROM campaigns WHERE id=?',[id]);
  if(!u.isAdmin&&c.created_by!==u.id)throw new AssetError(403,'Campaign owner required');
  await db.query('DELETE FROM campaign_deletion_queue WHERE campaign_id=?',[id]);
 });
}
export function startCampaignDeletion(notify:(id:string)=>Promise<void>){
 let running=false;
 const tick=async()=>{if(running)return;running=true;try{
  const rows=await pool.query('SELECT q.campaign_id FROM campaign_deletion_queue q LEFT JOIN campaign_billing b ON b.campaign_id=q.campaign_id WHERE b.campaign_id IS NULL OR b.paid_until<=? LIMIT 30',[Date.now()]);
  for(const r of rows)try{const result=await remove(r.campaign_id);if(result.deleted)await notify(r.campaign_id);}catch(e){console.error('Campaign deletion pending',r.campaign_id,e instanceof Error?e.message:'Unknown error');}
 }finally{running=false;}};
 const timer=setInterval(()=>void tick().catch(console.error),60000);timer.unref();void tick().catch(console.error);
}
