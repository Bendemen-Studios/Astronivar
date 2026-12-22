import {z} from 'zod';
import {TIERS,type PaidTier,type Tier,type PlanGrant,type AdminPlanGrant} from '../shared/plans.js';
const tiers=z.enum(['adventure','voyager','navigator','constellation']);
export const grantSchema=z.object({tier:tiers,durationDays:z.number().int().min(1).max(3650).nullable(),reason:z.string().trim().max(500).default('')}).strict();
export type GrantRow={id?:string;tier?:unknown;expires_ms?:number|string|null;revoked_ms?:number|string|null};
export function activeGrantTier(row:GrantRow|null|undefined,now=Date.now()):Tier{
 const tier=tiers.safeParse(row?.tier);
 if(!row||!tier.success||row.revoked_ms!=null)return 'free';
 if(row.expires_ms!==null&&(!Number.isFinite(Number(row.expires_ms))||Number(row.expires_ms)<=now))return 'free';
 return tier.data;
}
export function higherTier(a:Tier,b:Tier):Tier{return TIERS[a].players>=TIERS[b].players?a:b;}
export function grantView(row:GrantRow|null|undefined,now=Date.now()):PlanGrant|undefined{
 const tier=activeGrantTier(row,now);if(tier==='free'||!row?.id)return undefined;
 return {id:row.id,tier,expiresAt:row.expires_ms===null?null:Number(row.expires_ms)};
}
export function grantAudit(row:any,now=Date.now()):AdminPlanGrant{
 return {id:row.id,tier:tiers.parse(row.tier) as PaidTier,expiresAt:row.expires_ms===null?null:Number(row.expires_ms),grantedAt:Number(row.granted_ms),grantedBy:row.granter_name||row.granted_by,reason:row.reason,revokedAt:row.revoked_ms===null?null:Number(row.revoked_ms),revokedBy:row.revoker_name||row.revoked_by||null,active:activeGrantTier(row,now)!=='free'};
}
export function grantExpiry(days:number|null,now=Date.now()){return days===null?null:now+days*86400000;}
