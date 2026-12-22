import {pool} from './db.js';
import {mollie,providerMode} from './mollie.js';
import {stopLegacyRenewal} from './subscription-cancel-rules.js';
// Snapshot rows survive campaign deletion so provider cancellation is never lost.
export function startSubscriptionShutdown(){
 let running=false;
 const tick=async()=>{
  if(running)return;running=true;
  try{
   const rows=await pool.query('SELECT * FROM subscription_shutdown WHERE completed_ms IS NULL AND next_ms<=? ORDER BY next_ms LIMIT 25',[Date.now()]);
   for(const row of rows){
    try{
     await stopLegacyRenewal(row,providerMode(),mollie);
     const db=await pool.getConnection();
     try{await db.beginTransaction();await db.query("UPDATE campaign_billing SET state='cancelled',checkout_url=NULL,renewal_allowed=FALSE WHERE attempt_id=? AND renewal_allowed=FALSE",[row.attempt_id]);await db.query('UPDATE subscription_shutdown SET completed_ms=? WHERE attempt_id=?',[Date.now(),row.attempt_id]);await db.commit();}catch(e){await db.rollback();throw e;}finally{db.release();}
     console.log('Legacy subscription renewal stopped:',row.attempt_id);
    }catch(e){
     await pool.query('UPDATE subscription_shutdown SET attempts=attempts+1,next_ms=? WHERE attempt_id=?',[Date.now()+Math.min(3600000,60000*2**Math.min(Number(row.attempts),6)),row.attempt_id]);
     console.warn('Legacy subscription cancellation pending:',row.attempt_id,e instanceof Error?e.message:'Unknown error');
    }
   }
  }catch(e){console.error('Subscription shutdown queue failed',e);}finally{running=false;}
 };
 void tick();setInterval(()=>void tick(),60000).unref();
}
