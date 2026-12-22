export const DONATION_MIN_CENTS=100;
export const DONATION_MAX_CENTS=25000;
export const donationAmount=(cents:number)=>({currency:'EUR',value:(cents/100).toFixed(2)});
export function parseDonationAmount(value:string):number|null{
 if(!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(value.trim()))return null;
 const [whole,fraction='']=value.trim().replace(',','.').split('.');
 const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 return cents>=DONATION_MIN_CENTS&&cents<=DONATION_MAX_CENTS?cents:null;
}
export function donationStatus(payment:any,row:{id:string;amount_cents:number;provider_mode:string;payment_id?:string|null}):string|null{
 if(!payment||typeof payment.id!=='string'||!/^tr_[A-Za-z0-9]+$/.test(payment.id)||row.payment_id&&payment.id!==row.payment_id||payment.mode!==row.provider_mode||payment.metadata?.astronivarDonation!==row.id||payment.amount?.currency!=='EUR'||payment.amount?.value!==donationAmount(row.amount_cents).value||payment.sequenceType!=='oneoff'||payment.subscriptionId)return null;
 if(!['open','pending','authorized','paid','canceled','expired','failed'].includes(payment.status))return null;
 if(Number(payment.amountChargedBack?.value||0)>0)return 'charged_back';
 if(Number(payment.amountRefunded?.value||0)>0)return Number(payment.amountRefunded.value)>=row.amount_cents/100?'refunded':'partially_refunded';
 return payment.status;
}
