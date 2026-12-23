import {effectiveTier,campaignAccessTier} from './plan-rules.js';
import {grantView} from './plan-grants.js';
import type {AdminCampaign,AdminOverview} from '../shared/admin.js';
export function summarizeAdmin(rows:any[],counts:{users:number|string|bigint;admins:number|string|bigint},now=Date.now()):AdminOverview{
 const campaigns:AdminCampaign[]=rows.map(r=>{
  const grant={id:r.grant_id,tier:r.grant_tier,expires_ms:r.grant_expires_ms,revoked_ms:r.grant_revoked_ms};
  const active=grantView(grant,now);
  return {id:r.id,name:r.name,owner:r.owner_name??'',mode:r.mode==='automatic'?'automatic':'manual',members:Number(r.members),tier:campaignAccessTier(r,now,grant),paidTier:effectiveTier(r,now),...(active?{grant:active}:{}),live:!!Number(r.live)};
 });
 return {users:Number(counts.users),admins:Number(counts.admins),campaigns,activeGifts:campaigns.filter(c=>c.grant).length,paidCampaigns:campaigns.filter(c=>c.paidTier!=='free').length,liveSessions:campaigns.filter(c=>c.live).length};
}
export async function adminOverview(){
 const {pool}=await import('./db.js');
 const [counts,rows]=await Promise.all([
  pool.query('SELECT COUNT(*) AS users, COALESCE(SUM(is_admin),0) AS admins FROM users'),
  pool.query(`SELECT c.id,c.name,u.name AS owner_name,s.mode,b.tier,b.paid_until,b.provider_mode,g.id AS grant_id,g.tier AS grant_tier,g.expires_ms AS grant_expires_ms,g.revoked_ms AS grant_revoked_ms,
   (SELECT COUNT(*) FROM campaign_members m WHERE m.campaign_id=c.id) AS members,
   EXISTS(SELECT 1 FROM live_sessions l WHERE l.active_campaign=c.id) AS live
   FROM campaigns c LEFT JOIN users u ON u.id=c.created_by
   LEFT JOIN campaign_settings s ON s.campaign_id=c.id LEFT JOIN campaign_billing b ON b.campaign_id=c.id
   LEFT JOIN campaign_plan_grants g ON g.id=(SELECT gg.id FROM campaign_plan_grants gg WHERE gg.campaign_id=c.id AND gg.revoked_ms IS NULL ORDER BY gg.granted_ms DESC,gg.id DESC LIMIT 1)
   ORDER BY c.name,c.id`)
 ]);
 return summarizeAdmin(rows,counts[0]);
}
