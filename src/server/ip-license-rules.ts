import {licenseAmount,isIndie,qualifiesForIndie,type CommercialTier} from '../shared/ip-licenses.js';
export function nextYear(ms:number){
 const d=new Date(ms),month=d.getUTCMonth();
 d.setUTCFullYear(d.getUTCFullYear()+1);
 if(d.getUTCMonth()!==month)d.setUTCDate(0);
 return d.getTime();
}
export function anniversaryDate(ms:number){return new Date(nextYear(ms)).toISOString().slice(0,10);}
export function paymentState(p:any,row:any,mode:string){
 if(!p||p.mode!==mode||row.provider_mode!==mode||p.customerId!==row.customer_id||p.metadata?.astronivarLicense!==row.id||
 p.amount?.currency!=='EUR'||p.amount?.value!==licenseAmount(row.tier as CommercialTier).value||
 !(p.sequenceType==='first'&&p.id===row.payment_id||p.sequenceType==='recurring'&&row.subscription_id&&p.subscriptionId===row.subscription_id))return null;
 if(Number(p.amountChargedBack?.value||0)>0)return 'charged_back';
 if(Number(p.amountRefunded?.value||0)>0)return 'refunded';
 if(!['open','pending','authorized','paid','failed','expired','canceled'].includes(p.status))return null;
 if(p.status==='paid'&&(!Number.isFinite(Date.parse(p.paidAt))||Date.parse(p.paidAt)>Date.now()+60000))return null;
 return p.status as string;
}
export function indieEligible(row:any){return !isIndie(row.tier)||(!row.indie_ineligible_ms&&Number(row.indie_confirmed_ms)>0&&row.indie_team_size!=null&&row.indie_revenue_cents!=null&&qualifiesForIndie(Number(row.indie_team_size),Number(row.indie_revenue_cents)));}
export function commercialActive(row:any,now=Date.now()){return !!row&&row.provider_mode==='live'&&!row.revoked&&indieEligible(row)&&Number(row.paid_until_ms)>now;}
export function blocksCheckout(row:any,tier:CommercialTier,now=Date.now()){
 if(['open','pending','authorized','creating'].includes(row.first_status))return true;
 if(row.first_status==='paid'&&!row.renewal_stopped)return true;
 if(isIndie(tier)&&isIndie(row.tier)&&row.indie_ineligible_ms)return true;
 if(isIndie(row.tier)&&row.indie_ineligible_ms&&row.renewal_stopped&&!isIndie(tier))return false;
 return !row.revoked&&Number(row.paid_until_ms)>now;
}
export function subscriptionMatches(p:any,row:any){return p?.customerId===row.customer_id&&p?.mode===row.provider_mode&&p?.metadata?.astronivarLicense===row.id&&p?.amount?.currency==='EUR'&&p?.amount?.value===licenseAmount(row.tier).value&&p?.interval==='12 months';}
