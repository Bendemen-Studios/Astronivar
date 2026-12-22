import {activeGrantTier,higherTier,type GrantRow} from './plan-grants.js';
import {accessRules,type AccessTier,type Tier,type CampaignMode} from '../shared/plans.js';
import {fromStoredTier} from './billing-tier-storage.js';
import {AssetError} from './asset-rules.js';
export function effectiveTier(row:{tier?:unknown;paid_until?:number;provider_mode?:string}|null,now=Date.now()):Tier{
 const tier=fromStoredTier(row?.tier);
 return row&&tier&&(row.provider_mode!=='test'||(process.env.MOLLIE_ALLOW_TEST==='true'&&process.env.MOLLIE_API_KEY?.startsWith('test_')))&&Number(row.paid_until)>now?tier:'free';
}
// Paid entitlement depends on a verified, unexpired payment, not a subscription status or checkout redirect.
export const campaignAccessTier=(row:Parameters<typeof effectiveTier>[0]=null,now=Date.now(),grant:GrantRow|null=null):Tier=>higherTier(effectiveTier(row,now),activeGrantTier(grant,now));
export type Seat={user_id:string;role:string;player_mode?:number|boolean};
export function seats(rows:Seat[]){
 return {gms:rows.filter(r=>r.role==='gm'||r.role==='assistant_gm').length,players:rows.filter(r=>r.role==='player'||((r.role==='gm'||r.role==='assistant_gm')&&r.player_mode)).length};
}
export function fits(tier:AccessTier,rows:Seat[],mode:CampaignMode){
 const s=seats(rows);return s.gms<=1&&s.players<=accessRules(tier).players&&(mode!=='manual'||s.gms===1);
}
export function checkSeatChange(tier:AccessTier,mode:CampaignMode,before:Seat[],after:Seat[]){
 const b=seats(before),a=seats(after);
 // Grandfather existing oversized campaigns without allowing growth.
 if((a.gms>1&&a.gms>b.gms)||(a.players>accessRules(tier).players&&a.players>b.players))throw new AssetError(409,'Campaign seat limit reached');
 if(mode==='manual'&&a.gms===0&&(a.gms<b.gms||a.players>b.players))throw new AssetError(409,'Manual campaigns require a Game Master');
}
export function automaticAllowed(tier:AccessTier,mode:CampaignMode,rows:Seat[]){return mode==='automatic'&&accessRules(tier).ai&&fits(tier,rows,mode);}
export function addMonthUTC(ms:number){
 const d=new Date(ms),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return d.getTime();
}

// Existing cancelled subscriptions never recreate a recurring mandate.
export function mayCreateRenewal(row:{renewal_allowed?:unknown;state?:string;first_payment_id?:string;subscription_id?:string|null},paymentId:string,withdrawn:boolean){
 return !!row.renewal_allowed&&row.state==='pending'&&row.first_payment_id===paymentId&&!row.subscription_id&&!withdrawn;
}
