import {eur,type PaidTier} from '../shared/plans.js';
import {fromStoredTier} from './billing-tier-storage.js';
import {AssetError} from './asset-rules.js';
const key=()=>process.env.MOLLIE_API_KEY?.trim()||'';
export const providerMode=()=>key().startsWith('test_')?'test':'live';
const usableKey=()=>/^(live|test)_[A-Za-z0-9]+$/.test(key())&&/^https:\/\//.test(process.env.APP_ORIGIN||'');
export const billingEnabled=()=>usableKey()&&(providerMode()==='live'?process.env.MOLLIE_ENABLE_LIVE==='true':process.env.MOLLIE_ALLOW_TEST==='true');
export async function mollie(path:string,method='GET',body?:unknown,idempotency?:string,fetcher:typeof fetch=fetch){
 if(!usableKey())throw new AssetError(503,'Mollie is not configured');
 const r=await fetcher('https://api.mollie.com/v2'+path,{method,headers:{Authorization:'Bearer '+key(),'Content-Type':'application/json',...(idempotency?{'Idempotency-Key':idempotency}:{})},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw new AssetError(502,'Mollie request failed ('+r.status+')');
 return r.status===204?null:await r.json();
}
export const amount=(tier:PaidTier)=>({currency:'EUR',value:eur(tier)});
export function validPayment(p:any,row:any){
 const tier=fromStoredTier(row.tier);
 return !!tier&&p&&p.status==='paid'&&p.customerId===row.customer_id&&p.amount?.currency==='EUR'&&p.amount?.value===eur(tier)&&
 p.mode===row.provider_mode&&p.mode===providerMode()&&
 !(Number(p.amountRefunded?.value||0)>0)&&!(Number(p.amountChargedBack?.value||0)>0)&&
 ((p.id===row.first_payment_id&&p.sequenceType==='first')||(row.subscription_id&&p.subscriptionId===row.subscription_id&&p.sequenceType==='recurring'));
}
export function checkoutUrl(value:unknown){
 if(typeof value!=='string')throw new AssetError(502,'Missing Mollie checkout URL');
 const url=new URL(value);if(url.protocol!=='https:'||!(url.hostname==='mollie.com'||url.hostname.endsWith('.mollie.com')))throw new AssetError(502,'Invalid Mollie checkout URL');return url.href;
}
