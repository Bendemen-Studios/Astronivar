import type {PoolConnection} from 'mariadb';
import {pool} from './db.js';
import {effectiveTier,seats,automaticAllowed,checkSeatChange,type Seat} from './plan-rules.js';
import type {CampaignMode} from '../shared/plans.js';
type DB=PoolConnection|typeof pool;
export async function planState(db:DB,id:string){
 const [settings,billing,members]=await Promise.all([
 db.query('SELECT * FROM campaign_settings WHERE campaign_id=?',[id]),
 db.query('SELECT * FROM campaign_billing WHERE campaign_id=?',[id]),
 db.query('SELECT m.user_id,m.role,pm.user_id IS NOT NULL AS player_mode FROM campaign_members m LEFT JOIN galaxy_player_mode pm ON pm.campaign_id=m.campaign_id AND pm.user_id=m.user_id WHERE m.campaign_id=? ORDER BY m.user_id',[id])
 ]);
 const mode:CampaignMode=settings[0]?.mode||'manual',tier=effectiveTier(billing[0]||null);
 const effectiveMembers=(members as Seat[]).map(m=>({...m,player_mode:mode==='automatic'&&['hyperspace','star_cruiser','death_star'].includes(tier)&&!!m.player_mode}));
 return {mode,tier,settings:settings[0],billing:billing[0],members:effectiveMembers,...seats(effectiveMembers),automatic:automaticAllowed(tier,mode,effectiveMembers)};
}
export async function validateMember(db:PoolConnection,id:string,userId:string,role:string|null,playerMode=false){
 const p=await planState(db,id);
 const after=p.members.filter(r=>r.user_id!==userId);
 if(role)after.push({user_id:userId,role,player_mode:playerMode});
 checkSeatChange(p.tier,p.mode,p.members,after);
}
