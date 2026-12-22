import type {PoolConnection} from 'mariadb';
import {pool} from './db.js';
import {campaignAccessTier,seats,automaticAllowed,checkSeatChange,type Seat} from './plan-rules.js';
import {grantView} from './plan-grants.js';
import {accessRules,type CampaignMode} from '../shared/plans.js';
type DB=PoolConnection|typeof pool;
export async function planState(db:DB,id:string){
 const [settings,billing,members,grants]=await Promise.all([
 db.query('SELECT * FROM campaign_settings WHERE campaign_id=?',[id]),
 db.query('SELECT * FROM campaign_billing WHERE campaign_id=?',[id]),
 db.query('SELECT m.user_id,m.role,pm.user_id IS NOT NULL AS player_mode FROM campaign_members m LEFT JOIN galaxy_player_mode pm ON pm.campaign_id=m.campaign_id AND pm.user_id=m.user_id WHERE m.campaign_id=? ORDER BY m.user_id',[id]),
 db.query('SELECT id,tier,expires_ms,revoked_ms FROM campaign_plan_grants WHERE campaign_id=? AND revoked_ms IS NULL ORDER BY granted_ms DESC,id DESC LIMIT 1',[id])
 ]);
 const now=Date.now(),mode:CampaignMode=settings[0]?.mode||'manual',tier=campaignAccessTier(billing[0]??null,now,grants[0]??null),grant=grantView(grants[0],now);
 const effectiveMembers=(members as Seat[]).map(m=>({...m,player_mode:mode==='automatic'&&accessRules(tier).ai&&!!m.player_mode}));
 return {mode,tier,grant,settings:settings[0],billing:billing[0],members:effectiveMembers,...seats(effectiveMembers),automatic:automaticAllowed(tier,mode,effectiveMembers)};
}
export async function validateMember(db:PoolConnection,id:string,userId:string,role:string|null,playerMode=false){
 const p=await planState(db,id);
 const after=p.members.filter(r=>r.user_id!==userId);
 if(role)after.push({user_id:userId,role,player_mode:playerMode});
 checkSeatChange(p.tier,p.mode,p.members,after);
}
