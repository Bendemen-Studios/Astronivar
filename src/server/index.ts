import {deletionStatus,deleteCampaign,cancelDeletion,startCampaignDeletion} from './campaign-deletion.js';
import {registerEspionage} from "./espionage-routes.js";
import {registerWarfare} from './warfare-routes.js';
import {adminOverview} from './admin-overview.js';
import {registerPolitics,startPolitics} from './politics-routes.js';
import {registerFleets} from './fleet-routes.js';
import {seedAtlas,seedEmptyAtlases} from './atlas-seed.js';
import {registerProperty,startProperty} from './property-routes.js';
import {registerToolkit} from './toolkit.js';
import {registerIpLicenseRoutes,registerIpLicenseWebhook,startIpLicenses} from './ip-license-routes.js';
import {registerLegalSafety} from './legal-safety.js';
import {startLegalMail} from './legal-mail.js';
import {registerIndustry,startIndustry} from './industry.js';
import {termsVersion} from '../shared/legal.js';
import {legalConfig} from './legal-config.js';
import {registerBusinessAutomation,startBusinessAutomation} from './business-automation.js';
import {registerWorldRoutes} from './world-routes.js';
import {initialFactions,settingKind,universeCreationSchema,universeUpdateSchema,universeFromRow} from './universe-builder-rules.js';
import {newStory} from '../shared/story.js';
import {registerCommunityEvents,startCommunityEvents} from './community-events.js';
import {registerMultiplayer,startGlobalMissions} from './multiplayer.js';
import {registerIntelligence} from './intelligence.js';
import {registerAiGm} from './ai-gm.js';
import {registerLegacyQuests} from './legacy-quests.js';
import {registerDonationWebhook,registerDonationRoutes} from './donation-routes.js';
import {startSubscriptionShutdown} from './subscription-shutdown.js';
import {registerCampaignPlans,registerMollieWebhook,startWithdrawalQueue} from './campaign-plans.js';
import {campaignAccessTier} from './plan-rules.js';
import {accessRules} from '../shared/plans.js';
import {planState,validateMember} from './plan-db.js';
import {transaction} from './asset-routes.js';
import {aiDiagnostics} from './diagnostics.js';
import {registerAutonomy} from './autonomy.js';
import {registerBusinessRoutes} from './business-routes.js';
import {purgeExpiredNotes,sanitizeLegacyNotes} from './note-privacy.js';
import {registerNoteRoutes} from './note-routes.js';
import {registerEconomyRoutes} from './economy-routes.js';
import 'dotenv/config';
import express,{type Request,type Response,type NextFunction} from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {Server} from 'socket.io';
import {z,ZodError} from 'zod';
import {pool,migrate} from './db.js';
import {getToken,hashPassword,newToken,tokenHash,verifyPassword,passwordMinimum} from './security.js';
import {VERSION,type User,type Campaign,type Role,canManage,canManageMembers} from '../shared/model.js';

import {registerRpgRoutes} from './rpg-routes.js';
import {registerAssetRoutes} from './asset-routes.js';
import {AssetError} from './asset-rules.js';
import {registerShipOperations} from './ship-operations.js';
import {registerGalaxyRoutes} from './galaxy-routes.js';
import {registerStoryRoutes} from './story-routes.js';
import {registerLiveRoutes} from './live-routes.js';
import {GalaxyError} from './galaxy-rules.js';

const app=express(), server=createServer(app);
const origin=process.env.APP_ORIGIN||'http://localhost:3000';
const port=Number(process.env.PORT||process.env.SERVER_PORT||3000);
const secure=process.env.COOKIE_SECURE==='true';
const sessionMs=7*24*60*60*1000;
const io=new Server(server,{allowRequest:(req,done)=>done(null,!req.headers.origin||req.headers.origin===origin)});
app.disable('x-powered-by');
app.use('/api',(_req,res,next)=>{res.set('X-Robots-Tag','noindex, nofollow');next();});
app.use((req,res,next)=>{if(req.query.table||req.query.billing||req.query.next)res.set('X-Robots-Tag','noindex, nofollow');next();});
app.set('trust proxy',Number(process.env.TRUST_PROXY||0));
const publicLegal=legalConfig();
app.use(helmet({strictTransportSecurity:secure?undefined:false,contentSecurityPolicy:{directives:{upgradeInsecureRequests:secure?[]:null,connectSrc:["'self'",origin,...(publicLegal.ga4?['https://*.google-analytics.com','https://*.analytics.google.com','https://*.googletagmanager.com']:[])],scriptSrc:["'self'",...(publicLegal.ga4?['https://www.googletagmanager.com']:[])],imgSrc:["'self'",'data:',...(publicLegal.ga4?['https://*.google-analytics.com','https://*.googletagmanager.com']:[])]}}}));
app.use(express.json({limit:'128kb'}));
registerMollieWebhook(app);
registerDonationWebhook(app);
registerIpLicenseWebhook(app);
app.use('/api',(req,res,next)=>{
 res.set('Cache-Control','no-store');
 if(!['GET','HEAD','OPTIONS'].includes(req.method)&&req.headers.origin!==origin) {res.status(403).json({error:'Invalid request origin'});return;}
 next();
});
class HttpError extends Error{constructor(public status:number,message:string){super(message);}}
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
const query=async(sql:string,params:unknown[]=[])=>pool.query(sql,params);
const userFromRow=(r:any):User=>({id:r.id,email:r.email,name:r.name,isAdmin:!!r.is_admin});
async function auth(cookie?:string):Promise<User|null>{
 const token=getToken(cookie);if(!token)return null;
 const rows=await query("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id JOIN user_safety a ON a.user_id=u.id AND a.state='active' AND a.play_age_confirmed_at IS NOT NULL WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP()",[tokenHash(token)]);
 return rows.length?userFromRow(rows[0]):null;
}
async function requireUser(req:Request){const user=await auth(req.headers.cookie);if(!user)throw new HttpError(401,'Login required');return user;}
async function requireAdmin(req:Request){const u=await requireUser(req);if(!u.isAdmin)throw new HttpError(403,'Administrator required');return u;}
function campaignRow(r:any,u:User):Campaign{r.player_mode=r.player_mode&&r.mode==='automatic'&&accessRules(campaignAccessTier(r,Date.now(),{tier:r.grant_tier,expires_ms:r.grant_expires_ms,revoked_ms:r.grant_revoked_ms})).ai;return {universeKind:settingKind(r.universe_kind),id:r.id,name:r.name,description:r.description,era:r.era,galaxyDate:r.galaxy_date,location:r.location,chapter:r.chapter,treasury:Number(r.treasury),playerMode:!!r.player_mode&&(u.isAdmin||canManage(r.role)),role:r.player_mode&&(u.isAdmin||canManage(r.role))?'player':u.isAdmin?'admin':r.role};}
async function campaign(u:User,id:string):Promise<Campaign>{
 const rows=await query('SELECT c.*,m.role,pm.user_id AS player_mode,cs.mode,cb.tier,cb.paid_until,cb.provider_mode,g.tier AS grant_tier,g.expires_ms AS grant_expires_ms,g.revoked_ms AS grant_revoked_ms FROM campaigns c LEFT JOIN campaign_settings cs ON cs.campaign_id=c.id LEFT JOIN campaign_billing cb ON cb.campaign_id=c.id LEFT JOIN campaign_plan_grants g ON g.id=(SELECT gg.id FROM campaign_plan_grants gg WHERE gg.campaign_id=c.id AND gg.revoked_ms IS NULL ORDER BY gg.granted_ms DESC,gg.id DESC LIMIT 1) LEFT JOIN galaxy_player_mode pm ON pm.campaign_id=c.id AND pm.user_id=? LEFT JOIN campaign_members m ON c.id=m.campaign_id AND m.user_id=? WHERE c.id=? AND (m.user_id IS NOT NULL OR ?=TRUE)',[u.id,u.id,id,u.isAdmin]);
 if(!rows.length)throw new HttpError(404,'Campaign not found');const row=rows[0],c=campaignRow(row,u);
 if(!u.isAdmin){const p=await planState(pool,id);
  const gms=p.members.filter(m=>['gm','assistant_gm'].includes(m.role)).sort((a,b)=>a.user_id===row.created_by?-1:b.user_id===row.created_by?1:a.user_id.localeCompare(b.user_id));
  const players=p.members.filter(m=>m.role==='player'||m.player_mode).sort((a,b)=>a.user_id.localeCompare(b.user_id));
  if((p.mode==='manual'&&p.gms===0)||(['gm','assistant_gm'].includes(row.role)&&gms[0]?.user_id!==u.id)||(c.role==='player'&&!players.slice(0,accessRules(p.tier).players).some(m=>m.user_id===u.id)))return {...c,role:'spectator',playerMode:false};
 }
 return c;
}
function ensure(condition:boolean){if(!condition)throw new HttpError(403,'Insufficient permissions');}
const short=(max:number)=>z.string().trim().min(1).max(max);
const credentials=z.object({email:z.string().email().max(254).transform(x=>x.toLowerCase()),password:z.string().min(1).max(128)});
const passwordMinLength=passwordMinimum();
const accountSchema=credentials.extend({name:short(100),password:z.string().min(passwordMinLength).max(128)});
const campaignSchema=z.object({name:short(120),description:z.string().trim().max(4000),era:short(100),galaxyDate:short(70),location:short(120),chapter:short(120),treasury:z.number().int().min(0).max(999999999999)});
const roleSchema=z.enum(['gm','assistant_gm','player','spectator']);
const cookieOptions={httpOnly:true,secure,sameSite:'strict' as const,path:'/',maxAge:sessionMs};
const loginLimiter=rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:true,legacyHeaders:false,handler:(_req,res)=>{res.status(429).json({error:'Too many login attempts'});}});
const fakeHash=await hashPassword(newToken());
app.get('/api/config',(_req,res)=>{res.json({passwordMinLength,legal:publicLegal});});
app.get('/api/health',route(async(_req,res)=>{await query('SELECT 1');res.json({ok:true,version:VERSION});}));
app.get('/api/admin/overview',route(async(req,res)=>{await requireAdmin(req);res.json(await adminOverview());}));
app.get('/api/admin/diagnostics',route(async(req,res)=>{
 await requireAdmin(req);
 let database=false;try{await query('SELECT 1');database=true;}catch{}
 const ai=await aiDiagnostics();
 res.json({version:VERSION,database,ai,stun:!!process.env.LIVE_STUN_URL,turn:!!(process.env.LIVE_TURN_URL&&process.env.LIVE_TURN_SECRET),turnTls:!!(process.env.LIVE_TURN_URL?.startsWith('turns:')&&process.env.LIVE_TURN_SECRET),origin,secure});
}));
app.post('/api/auth/login',loginLimiter,route(async(req,res)=>{
 const input=credentials.extend({playAgeConfirmed:z.literal(true)}).parse(req.body);
 const rows=await query('SELECT * FROM users WHERE email=?',[input.email]);
 const valid=await verifyPassword(input.password,rows[0]?.password_hash||fakeHash);
 if(!rows.length||!valid)throw new HttpError(401,'Invalid email or password');
 const [safety]=await query('SELECT state FROM user_safety WHERE user_id=?',[rows[0].id]);if(safety&&safety.state!=='active')throw new HttpError(403,'Account unavailable; use Report & appeal');
 await query("INSERT INTO user_safety(user_id,play_age_confirmed_at) VALUES(?,CURRENT_TIMESTAMP) ON DUPLICATE KEY UPDATE play_age_confirmed_at=COALESCE(play_age_confirmed_at,CURRENT_TIMESTAMP)",[rows[0].id]);
 const previous=getToken(req.headers.cookie);if(previous)await query('DELETE FROM sessions WHERE token_hash=?',[tokenHash(previous)]);
 const token=newToken();await query('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 DAY))',[tokenHash(token),rows[0].id]);
 res.cookie('lg_session',token,cookieOptions).json(userFromRow(rows[0]));
}));
app.get('/api/auth/me',route(async(req,res)=>{res.json(await requireUser(req));}));
app.post('/api/auth/logout',route(async(req,res)=>{const token=getToken(req.headers.cookie);if(token)await query('DELETE FROM sessions WHERE token_hash=?',[tokenHash(token)]);res.clearCookie('lg_session',{httpOnly:true,secure,sameSite:'strict',path:'/'}).json({ok:true});}));
app.post('/api/auth/password',route(async(req,res)=>{
 const u=await requireUser(req),body=z.object({current:z.string().min(1).max(128),password:z.string().min(passwordMinLength).max(128)}).parse(req.body);
 const rows=await query('SELECT password_hash FROM users WHERE id=?',[u.id]);
 if(!await verifyPassword(body.current,rows[0].password_hash))throw new HttpError(400,'Incorrect current password');
 const conn=await pool.getConnection();try{await conn.beginTransaction();await conn.query('UPDATE users SET password_hash=? WHERE id=?',[await hashPassword(body.password),u.id]);await conn.query('DELETE FROM sessions WHERE user_id=?',[u.id]);await conn.commit();}catch(e){await conn.rollback();throw e;}finally{conn.release();}
 res.clearCookie('lg_session',{httpOnly:true,secure,sameSite:'strict',path:'/'}).json({ok:true});
}));
app.get('/api/users',route(async(req,res)=>{await requireAdmin(req);res.json((await query('SELECT id,email,name,is_admin FROM users ORDER BY name')).map(userFromRow));}));
app.post('/api/auth/register',loginLimiter,route(async(req,res)=>{
 const b=accountSchema.extend({termsAccepted:z.literal(true),playAgeConfirmed:z.literal(true)}).parse(req.body),id=randomUUID(),db=await pool.getConnection();
 try{await db.beginTransaction();await db.query('INSERT INTO users (id,email,name,password_hash) VALUES (?,?,?,?)',[id,b.email,b.name,await hashPassword(b.password)]);await db.query('INSERT INTO user_terms_acceptance(user_id,terms_version) VALUES(?,?)',[id,termsVersion]);await db.query('INSERT INTO user_safety(user_id,play_age_confirmed_at) VALUES(?,CURRENT_TIMESTAMP)',[id]);await db.commit();}catch(e){await db.rollback();throw e;}finally{db.release();}
 res.status(201).json({ok:true});
}));
app.post('/api/users',route(async(req,res)=>{await requireAdmin(req);const b=accountSchema.parse(req.body);const id=randomUUID();await query('INSERT INTO users (id,email,name,password_hash) VALUES (?,?,?,?)',[id,b.email,b.name,await hashPassword(b.password)]);res.status(201).json({id,email:b.email,name:b.name,isAdmin:false});}));
app.get('/api/campaigns',route(async(req,res)=>{const u=await requireUser(req);const rows=await query('SELECT c.*,m.role,pm.user_id AS player_mode,cs.mode,cb.tier,cb.paid_until,cb.provider_mode,g.tier AS grant_tier,g.expires_ms AS grant_expires_ms,g.revoked_ms AS grant_revoked_ms FROM campaigns c LEFT JOIN campaign_settings cs ON cs.campaign_id=c.id LEFT JOIN campaign_billing cb ON cb.campaign_id=c.id LEFT JOIN campaign_plan_grants g ON g.id=(SELECT gg.id FROM campaign_plan_grants gg WHERE gg.campaign_id=c.id AND gg.revoked_ms IS NULL ORDER BY gg.granted_ms DESC,gg.id DESC LIMIT 1) LEFT JOIN galaxy_player_mode pm ON pm.campaign_id=c.id AND pm.user_id=? LEFT JOIN campaign_members m ON c.id=m.campaign_id AND m.user_id=? WHERE m.user_id IS NOT NULL OR ?=TRUE ORDER BY c.created_at DESC',[u.id,u.id,u.isAdmin]);res.json(await Promise.all(rows.map((r:any)=>u.isAdmin?campaignRow(r,u):campaign(u,r.id))));}));
async function event(id:string,u:User,message:string,priv=false){await query('INSERT INTO campaign_events(id,campaign_id,actor_id,message,private_to_gm) VALUES (?,?,?,?,?)',[randomUUID(),id,u.id,message,priv]);}
app.post('/api/campaigns',route(async(req,res)=>{
 const u=await requireUser(req),b=campaignSchema.extend({universe:universeCreationSchema.default({kind:'nexus'})}).parse(req.body),id=randomUUID(),conn=await pool.getConnection();
 try{await conn.beginTransaction();await conn.query('INSERT INTO campaigns(id,name,description,era,galaxy_date,location,chapter,treasury,created_by) VALUES (?,?,?,?,?,?,?,?,?)',[id,b.name,b.description,b.era,b.galaxyDate,b.location,b.chapter,b.treasury,u.id]);await conn.query('INSERT INTO campaign_members VALUES (?,?,?)',[id,u.id,'gm']);await conn.query('INSERT INTO campaign_settings(campaign_id) VALUES(?)',[id]);if(b.universe.kind==='custom')await conn.query('UPDATE campaigns SET universe_kind=?,universe_name=?,universe_premise=?,universe_technology=?,universe_tone=? WHERE id=?',['custom',b.universe.name,b.universe.premise,b.universe.technology,b.universe.tone,id]);for(const faction of initialFactions(b.universe.kind))await conn.query("INSERT INTO story_entries(id,campaign_id,kind,visible,data) VALUES(?,?,'factions',TRUE,?)",[randomUUID(),id,JSON.stringify({...newStory(),...faction,visible:true,status:'active'})]);if(b.treasury>0)await conn.query("INSERT INTO credit_transactions(campaign_id,request_id,actor_id,kind,to_ref,to_name,amount,to_balance,note) VALUES (?,?,?,'opening','treasury','Campaign treasury',?,?,'Opening balance')",[id,id,u.id,b.treasury,b.treasury]);await conn.query('INSERT INTO campaign_events(id,campaign_id,actor_id,message) VALUES (?,?,?,?)',[randomUUID(),id,u.id,'Campaign created']);await seedAtlas(conn,id,b.location);await conn.commit();}catch(e){await conn.rollback();throw e;}finally{conn.release();}
 res.status(201).json(await campaign(u,id));
}));
app.get('/api/campaigns/:id',route(async(req,res)=>{
 const u=await requireUser(req),c=await campaign(u,req.params.id);
 const members=await query('SELECT u.id,u.name,m.role FROM campaign_members m JOIN users u ON m.user_id=u.id WHERE m.campaign_id=? ORDER BY u.name',[c.id]);
 const rows=await query('SELECT e.id,e.message,u.name AS actor,e.private_to_gm,e.created_at FROM campaign_events e JOIN users u ON e.actor_id=u.id WHERE e.campaign_id=? AND (e.private_to_gm=FALSE OR ?=TRUE) ORDER BY e.created_at DESC,e.id DESC LIMIT 50',[c.id,canManage(c.role)]);
 const counts=await query('SELECT COUNT(*) AS count FROM characters WHERE campaign_id=? AND status=\'active\' AND (?=TRUE OR (owner_id=? AND ?=TRUE))',[c.id,canManage(c.role),u.id,c.role==='player']);
 const locationCount=await query('SELECT COUNT(*) AS count FROM galaxy_locations WHERE campaign_id=? AND archived=FALSE AND (?=TRUE OR hidden=FALSE)',[c.id,canManage(c.role)]);
 const shipCount=await query('SELECT COUNT(*) AS count FROM ships s LEFT JOIN characters ch ON ch.id=s.owner_character_id WHERE s.campaign_id=? AND (?=TRUE OR s.owner_character_id IS NULL OR (?=TRUE AND (ch.owner_id=? OR EXISTS(SELECT 1 FROM ship_crew sc JOIN characters cm ON cm.id=sc.character_id WHERE sc.ship_id=s.id AND cm.owner_id=?))))',[c.id,canManage(c.role),c.role==='player',u.id,u.id]);
 res.json({campaign:c,members,characterCount:Number(counts[0].count),locationCount:Number(locationCount[0].count),shipCount:Number(shipCount[0].count),events:rows.map((r:any)=>({id:r.id,message:r.message,actor:r.actor,privateToGm:!!r.private_to_gm,createdAt:r.created_at}))});
}));
app.get('/api/campaigns/:id/universe',route(async(req,res)=>{
 const u=await requireUser(req),c=await campaign(u,req.params.id);
 const [row]=await query('SELECT universe_kind,universe_name,universe_premise,universe_technology,universe_tone,universe_revision FROM campaigns WHERE id=?',[c.id]);
 res.json(universeFromRow(row));
}));
app.put('/api/campaigns/:id/universe',route(async(req,res)=>{
 const u=await requireUser(req),c=await campaign(u,req.params.id);ensure(canManage(c.role));
 const b=universeUpdateSchema.parse(req.body);
 await transaction(c.id,async db=>{
  const p=await planState(db,c.id),[owner]=await db.query('SELECT created_by FROM campaigns WHERE id=?',[c.id]);
  const gms=p.members.filter(m=>['gm','assistant_gm'].includes(m.role)).sort((a,b)=>a.user_id===owner.created_by?-1:b.user_id===owner.created_by?1:a.user_id.localeCompare(b.user_id));
  ensure((u.isAdmin||gms[0]?.user_id===u.id)&&!p.members.some(m=>m.user_id===u.id&&m.player_mode));
  if(c.universeKind!=='custom')throw new HttpError(409,'Nexus setting cannot be edited');
  const result=await db.query("UPDATE campaigns SET universe_name=?,universe_premise=?,universe_technology=?,universe_tone=?,universe_revision=universe_revision+1 WHERE id=? AND universe_kind='custom' AND universe_revision=?",[b.name,b.premise,b.technology,b.tone,c.id,b.revision]);
  if(!result.affectedRows)throw new HttpError(409,'Universe changed; reload before saving');
  await db.query('INSERT INTO campaign_events(id,campaign_id,actor_id,message) VALUES (?,?,?,?)',[randomUUID(),c.id,u.id,'Universe settings updated']);
 });await notify(c.id);res.json({ok:true});
}));
app.patch('/api/campaigns/:id',route(async(req,res)=>{
 const u=await requireUser(req),c=await campaign(u,req.params.id);ensure(canManage(c.role));const b=campaignSchema.parse(req.body);
 await query('UPDATE campaigns SET name=?,description=?,era=?,galaxy_date=?,location=?,chapter=? WHERE id=?',[b.name,b.description,b.era,b.galaxyDate,b.location,b.chapter,c.id]);
 await event(c.id,u,'Campaign settings updated');await notify(c.id);res.json(await campaign(u,c.id));
}));
app.post('/api/campaigns/:id/events',route(async(req,res)=>{
 const u=await requireUser(req),c=await campaign(u,req.params.id);ensure(canManage(c.role));const b=z.object({message:short(500),privateToGm:z.boolean().default(false)}).parse(req.body);await event(c.id,u,b.message,b.privateToGm);await notify(c.id,b.privateToGm);res.status(201).json({ok:true});
}));
app.get('/api/campaigns/:id/deletion',route(async(req,res)=>{const u=await requireUser(req),c=await campaign(u,req.params.id);res.json(await deletionStatus(c.id,u));}));
app.delete('/api/campaigns/:id',route(async(req,res)=>{const u=await requireUser(req),c=await campaign(u,req.params.id);const b=z.object({confirmation:z.string().min(1).max(200)}).parse(req.body);const result=await deleteCampaign(c.id,u,b.confirmation);await notify(c.id);res.json(result);}));
app.delete('/api/campaigns/:id/deletion',route(async(req,res)=>{const u=await requireUser(req),c=await campaign(u,req.params.id);await cancelDeletion(c.id,u);await notify(c.id);res.json({ok:true});}));
app.delete('/api/campaigns/:id/events/:eventId',route(async(req,res)=>{const u=await requireUser(req),c=await campaign(u,req.params.id);ensure(canManage(c.role));const id=z.string().uuid().parse(req.params.eventId);await transaction(c.id,async db=>{const r=await db.query('DELETE FROM campaign_events WHERE campaign_id=? AND id=?',[c.id,id]);if(!r.affectedRows)throw new HttpError(404,'Event not found');});await notify(c.id);res.json({ok:true});}));
app.put('/api/campaigns/:id/members',route(async(req,res)=>{
 const u=await requireUser(req),c=await campaign(u,req.params.id);ensure(canManageMembers(c.role));
 const b=z.object({email:z.string().email().transform(x=>x.toLowerCase()),role:roleSchema}).parse(req.body);
 const rows=await query('SELECT id,is_admin FROM users WHERE email=?',[b.email]);if(!rows.length)throw new HttpError(404,'Account not found');if(rows[0].is_admin||rows[0].id===u.id)throw new HttpError(400,'Cannot change administrator or own role');
 if(c.role!=='admin'&&b.role==='gm')throw new HttpError(403,'Only administrator can assign GM');
 const target=await query('SELECT role FROM campaign_members WHERE campaign_id=? AND user_id=?',[c.id,rows[0].id]);if(c.role!=='admin'&&target[0]?.role==='gm')throw new HttpError(403,'Only administrator can change GM');
 await transaction(c.id,async db=>{await validateMember(db,c.id,rows[0].id,b.role);await db.query('DELETE FROM galaxy_player_mode WHERE campaign_id=? AND user_id=?',[c.id,rows[0].id]);await db.query('INSERT INTO campaign_members(campaign_id,user_id,role) VALUES (?,?,?) ON DUPLICATE KEY UPDATE role=VALUES(role)',[c.id,rows[0].id,b.role]);});
 await event(c.id,u,'Membership updated');await notify(c.id);res.json({ok:true});
}));
app.delete('/api/campaigns/:id/members/:uid',route(async(req,res)=>{
 const u=await requireUser(req),c=await campaign(u,req.params.id);ensure(canManageMembers(c.role));
 const rows=await query('SELECT m.role,u.is_admin FROM campaign_members m JOIN users u ON u.id=m.user_id WHERE m.campaign_id=? AND m.user_id=?',[c.id,req.params.uid]);
 if(!rows.length)throw new HttpError(404,'Member not found');if(rows[0].is_admin||req.params.uid===u.id||(c.role!=='admin'&&rows[0].role==='gm'))throw new HttpError(403,'Cannot remove this member');
 await transaction(c.id,async db=>{await validateMember(db,c.id,req.params.uid,null);await db.query('DELETE FROM galaxy_player_mode WHERE campaign_id=? AND user_id=?',[c.id,req.params.uid]);await db.query('DELETE FROM campaign_members WHERE campaign_id=? AND user_id=?',[c.id,req.params.uid]);});await event(c.id,u,'Membership removed');await notify(c.id);res.json({ok:true});
}));
// Only non-sensitive invalidation messages; every data read is independently authorized.
io.use(async(socket,next)=>{try{const u=await auth(socket.handshake.headers.cookie);if(!u)return next(new Error('Unauthorized'));next();}catch{next(new Error('Unavailable'));}});
io.on('connection',socket=>{socket.on('watch',async(id:unknown)=>{try{if(typeof id!=='string')return;const u=await auth(socket.handshake.headers.cookie);if(!u)return socket.disconnect();await campaign(u,id);for(const r of socket.rooms)if(r!==socket.id)await socket.leave(r);await socket.join('campaign:'+id);}catch{socket.emit('access-lost');}});});
async function notify(id:string,privateToGm=false,ownerId?:string|null){const sockets=await io.in('campaign:'+id).fetchSockets();for(const s of sockets){try{const u=await auth(s.handshake.headers.cookie);if(!u)throw Error();const c=await campaign(u,id);if(!privateToGm||canManage(c.role)||u.id===ownerId)s.emit('campaign-changed',id);}catch{s.emit('access-lost');await s.leave('campaign:'+id);}}}
registerCampaignPlans(app,{requireUser,campaign,notify});
registerToolkit(app,{requireUser,campaign,notify});
registerDonationRoutes(app,requireUser);
registerIpLicenseRoutes(app,requireUser);
registerLegalSafety(app,{requireUser,requireAdmin,auth,disconnect:async id=>{for(const socket of await io.fetchSockets()){const user=socket.data.userId;if(user===id)socket.disconnect(true);else if(!await auth(socket.handshake.headers.cookie))socket.disconnect(true);}}});
registerMultiplayer(app,{requireUser,campaign,notify});
registerCommunityEvents(app,{requireUser});
registerWorldRoutes(app,{requireUser,campaign,notify});
registerBusinessAutomation(app,{requireUser,campaign,notify});
registerIndustry(app,{requireUser,campaign,notify});
registerProperty(app,{requireUser,campaign,notify});
registerFleets(app,{requireUser,campaign,notify});
registerWarfare(app,{requireUser,campaign,notify});
registerEspionage(app,{requireUser,campaign,notify});
registerPolitics(app,{requireUser,campaign,notify});
registerLegacyQuests(app,{requireUser,campaign,notify});
registerAiGm(app,{requireUser,campaign,notify});
const startIntelligence=registerIntelligence(app,{requireUser,campaign,notify});
registerRpgRoutes(app,{requireUser,campaign,notify,fail:(status,message)=>{throw new HttpError(status,message);}});
registerAssetRoutes(app,{requireUser,campaign,notify,fail:(status,message)=>{throw new HttpError(status,message);}});
registerShipOperations(app,{requireUser,campaign,notify});
registerGalaxyRoutes(app,{requireUser,campaign,notify,fail:(status,message)=>{throw new HttpError(status,message);}});
registerLiveRoutes(app,io,{requireUser,auth,campaign,notify,fail:(status,message)=>{throw new HttpError(status,message);}});
registerEconomyRoutes(app,{requireUser,campaign,notify,fail:(status,message)=>{throw new HttpError(status,message);}});
registerBusinessRoutes(app,{requireUser,campaign,notify,fail:(status,message)=>{throw new HttpError(status,message);}});
const startCycles=registerAutonomy(app,{requireUser,campaign,notify});
app.put('/api/campaigns/:id/player-mode',route(async(req,res)=>{
 const u=await requireUser(req),c=await campaign(u,req.params.id);
 const {enabled}=z.object({enabled:z.boolean()}).strict().parse(req.body);
 ensure(canManage(c.role)||!!c.playerMode);
 await transaction(c.id,async db=>{const p=await planState(db,c.id);if(enabled){ensure(p.automatic);const m=p.members.find(m=>m.user_id===u.id);ensure(!!m&&['gm','assistant_gm'].includes(m.role));await validateMember(db,c.id,u.id,m!.role,true);await db.query('INSERT IGNORE INTO galaxy_player_mode(campaign_id,user_id) VALUES(?,?)',[c.id,u.id]);}else await db.query('DELETE FROM galaxy_player_mode WHERE campaign_id=? AND user_id=?',[c.id,u.id]);});
 await event(c.id,u,enabled?'Player mode enabled':'GM mode restored');await notify(c.id);res.json({ok:true});
}));
registerNoteRoutes(app,{requireUser,campaign,notify,fail:(status,message)=>{throw new HttpError(status,message);}});
registerStoryRoutes(app,{requireUser,campaign,notify,fail:(status,message)=>{throw new HttpError(status,message);}});
app.use('/api',(_req,res)=>{res.status(404).json({error:'Not found'});});
app.use(express.static(resolve('dist/client'),{setHeaders:(res,file)=>{if(file.endsWith('/index.html'))res.setHeader('Cache-Control','no-store');}}));
app.use('/assets',(_req,res)=>{res.status(404).send('Asset not found; reload the page');});
app.get('*',(req,res)=>{const path=req.path.replace(/\/$/,'')||'/';if(!['/','/terms','/privacy','/disclaimer','/imprint','/cookies','/guidelines','/report','/licenses','/downloads','/donate'].includes(path)){res.set('X-Robots-Tag','noindex');res.status(404).send('Page not found');return;}if(path!=='/')res.set('X-Robots-Tag','noindex');res.set('Cache-Control','no-store');res.sendFile(resolve('dist/client/index.html'));});
app.use((err:any,_req:Request,res:Response,_next:NextFunction)=>{
 if(err instanceof HttpError||err instanceof AssetError||err instanceof GalaxyError){res.status(err.status).json({error:err.message});return;}
 if(err instanceof ZodError){res.status(400).json({error:err.issues.map(i=>i.path.join('.')+': '+i.message).join('; ')});return;}
 if(err.code==='ER_DUP_ENTRY'){res.status(409).json({error:_req.path==='/api/users'?'Email already exists':'Duplicate name or record'});return;}
 if(err.status===413){res.status(413).json({error:'Audio exceeds upload limit'});return;}
 if(err.status===400){res.status(400).json({error:'Invalid request'});return;}
 console.error(err);res.status(500).json({error:'Internal server error'});
});
await migrate();
await seedEmptyAtlases();
await sanitizeLegacyNotes();
await purgeExpiredNotes();
const noteRetention=setInterval(()=>void purgeExpiredNotes().catch(console.error),3600000);noteRetention.unref();
startCycles();
startIntelligence();
startGlobalMissions();
startCommunityEvents();
startBusinessAutomation(notify);
startIndustry(notify);
startProperty(notify);
startPolitics(notify);
startLegalMail();
startWithdrawalQueue();
startCampaignDeletion(notify);
startSubscriptionShutdown();
startIpLicenses();
await query('DELETE FROM sessions WHERE expires_at<=UTC_TIMESTAMP()');
const cleanup=setInterval(()=>void query('DELETE FROM sessions WHERE expires_at<=UTC_TIMESTAMP()').catch(console.error),3600000);cleanup.unref();
server.listen(port,'0.0.0.0',()=>console.log('Astronivar listening on '+port));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{clearInterval(cleanup);io.close(()=>{void pool.end().then(()=>process.exit(0));});});
