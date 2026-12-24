export function deletionState(billing:{state:string;renewal_allowed?:unknown;paid_until:unknown}|undefined,now:number){
 if(!billing)return 'ready';
 if(!['cancelled','failed'].includes(billing.state)||billing.renewal_allowed)return 'cancel-first';
 return Number(billing.paid_until)>now?'scheduled':'ready';
}
