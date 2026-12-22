type Provider=(path:string,method?:string)=>Promise<any>;
type LegacySubscription={customer_id:string;subscription_id:string;provider_mode:string};
// Verify the provider object before marking the local queue complete.
export async function stopLegacyRenewal(row:LegacySubscription,mode:string,request:Provider){
 if(row.provider_mode!==mode)throw Error('Mollie provider mode mismatch');
 if(!/^cst_[A-Za-z0-9]+$/.test(row.customer_id)||!/^sub_[A-Za-z0-9]+$/.test(row.subscription_id))throw Error('Invalid stored provider IDs');
 const path='/customers/'+row.customer_id+'/subscriptions/'+row.subscription_id;
 const matches=(value:any)=>value?.id===row.subscription_id&&value?.mode===mode;
 const existing=await request(path);
 if(!matches(existing))throw Error('Mollie subscription identity mismatch');
 if(['canceled','completed'].includes(existing.status))return;
 const result=await request(path,'DELETE');
 if(!matches(result)||result.status!=='canceled')throw Error('Mollie has not confirmed cancellation');
}
