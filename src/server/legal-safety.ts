import {randomUUID,randomBytes,createHash} from 'node:crypto';
import type {Express,Request,Response,NextFunction} from 'express';
import rateLimit from 'express-rate-limit';
import {z} from 'zod';
import {pool} from './db.js';
import {AssetError} from './asset-rules.js';
import {privacySchema,reportSchema,decisionSchema,privacyDecision} from './legal-rules.js';
import {enqueueMail,mailReady} from './legal-mail.js';
import {verifyPassword,hashPassword} from './security.js';
import type {User} from '../shared/model.js';
type Ctx={requireUser:(req:Request)=>Promise<User>;requireAdmin:(req:Request)=>Promise<User>;auth:(cookie?:string)=>Promise<User|null>;disconnect:(id:string)=>Promise<void>};
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
const need=(ok:unknown,message:string,status=409)=>{if(!ok)throw new AssetError(status,message);};
const uuid=z.string().uuid(),receipt=z.string().regex(/^[a-f0-9]{64}$/),digest=(value:string)=>createHash('sha256').update(value).digest('hex');
export function registerLegalSafety(app:Express,ctx:Ctx){
 const limiter=rateLimit({windowMs:60000,limit:10,standardHeaders:true,legacyHeaders:false});
 const userPath='/api/privacy',adminPath='/api/admin/legal';
 app.get(userPath+'/requests',route(async(req,res)=>{const u=await ctx.requireUser(req);res.json(await pool.query('SELECT id,kind,details,status,response,created_ms,updated_ms FROM privacy_requests WHERE user_id=? ORDER BY created_ms DESC',[u.id]));}));
 app.get(userPath+'/export',limiter,route(async(req,res)=>{
  const u=await ctx.requireUser(req);
  // Only records attributable to this account. No password hashes, sessions, provider secrets, other members' private data or shared GM notes.
  const scopes:Record<string,string>={
   account:'SELECT id,email,name,is_admin,created_at FROM users WHERE id=?',
   terms:'SELECT terms_version,accepted_at FROM user_terms_acceptance WHERE user_id=?',
   age:'SELECT play_age_confirmed_at,adult_confirmed_at,state FROM user_safety WHERE user_id=?',
   memberships:'SELECT campaign_id,role FROM campaign_members WHERE user_id=?',
   characters:'SELECT id,campaign_id,name,species,career,biography,sheet,status,xp_total,xp_available,created_at FROM characters WHERE owner_id=?',
   legacy:'SELECT l.* FROM character_legacy l JOIN characters c ON c.id=l.character_id WHERE c.owner_id=?',
   eventRegistrations:'SELECT event_key,avatar_name,avatar_role,joined_ms FROM community_event_players WHERE user_id=?',
   eventActions:'SELECT event_key,chapter_no,choice_no,die,bonus,passed,note,created_ms FROM community_event_actions WHERE user_id=?',
   eventLinks:'SELECT event_key,character_id,relationship FROM community_event_legacy WHERE user_id=?',
   campaignActions:'SELECT campaign_id,message,private_to_gm,created_at FROM campaign_events WHERE actor_id=?',
   dice:'SELECT campaign_id,character_name,formula,result,total,note,visibility,created_at FROM dice_rolls WHERE actor_id=?',
   ownNoteChunks:'SELECT session_id,source,created_at FROM note_chunks WHERE actor_id=?',
   questContributions:'SELECT quest_id,objective_text,description,created_at FROM quest_contributions WHERE user_id=?',
   globalActions:'SELECT week_key,campaign_id,objective_no,character_name,action_text,created_ms FROM global_actions WHERE user_id=?',
   multiplayerTurns:'SELECT link_id,campaign_id,character_name,action_text,dice_value,created_ms FROM multiplayer_turns WHERE user_id=?',
   subscriptions:'SELECT campaign_id,tier,state,paid_until FROM campaign_billing WHERE payer_id=?',
   contracts:'SELECT attempt_id,campaign_id,tier,price_cents,terms_version,terms_text,accepted_ms,paid_ms FROM purchase_contracts WHERE payer_id=?',
   withdrawals:'SELECT attempt_id,campaign_id,requested_ms,status,renewal_stopped,response FROM withdrawal_requests WHERE payer_id=?',
   privacyRequests:'SELECT id,kind,details,status,response,created_ms,updated_ms FROM privacy_requests WHERE user_id=?',
   reports:'SELECT id,kind,locator,reason,status,decision,created_ms,updated_ms FROM safety_reports WHERE reporter_id=?'
  };
  const out:Record<string,unknown>={generatedAt:new Date().toISOString(),scope:'Account-attributable self-service copy; request a reviewed full GDPR access or portability response for other data.'};
  for(const [key,sql] of Object.entries(scopes))out[key]=await pool.query(sql,[u.id]);
  res.set('Content-Disposition','attachment; filename="astronivar-personal-data.json"').json(out);
 }));
 app.post(userPath+'/requests',limiter,route(async(req,res)=>{
  const u=await ctx.requireUser(req),b=privacySchema.parse(req.body),id=randomUUID(),now=Date.now(),db=await pool.getConnection();
  try{await db.beginTransaction();await db.query('SELECT id FROM users WHERE id=? FOR UPDATE',[u.id]);
   const [prior]=await db.query("SELECT id FROM privacy_requests WHERE user_id=? AND kind=? AND status IN ('open','review')",[u.id,b.kind]);need(!prior,'There is already an open request of this type');
   await db.query('INSERT INTO privacy_requests(id,user_id,kind,details,created_ms,updated_ms) VALUES(?,?,?,?,?,?)',[id,u.id,b.kind,b.details,now,now]);
   await enqueueMail(db,'privacy-'+id,u.email,'Astronivar privacy request received','Request '+id+' ('+b.kind+') received on '+new Date(now).toISOString()+'. We will assess and respond within the applicable statutory timeframe. Contact info@bendemen.nl for assistance.');await db.commit();
  }catch(e){await db.rollback();throw e;}finally{db.release();}res.status(201).json({id});
 }));
 app.post(userPath+'/requests/:id/cancel',limiter,route(async(req,res)=>{const u=await ctx.requireUser(req),id=uuid.parse(req.params.id);const r=await pool.query("UPDATE privacy_requests SET status='cancelled',updated_ms=? WHERE id=? AND user_id=? AND status IN ('open','review')",[Date.now(),id,u.id]);need(r.affectedRows===1,'Request cannot be cancelled');res.json({ok:true});}));
 app.post('/api/safety/report',limiter,route(async(req,res)=>{
  const u=await ctx.auth(req.headers.cookie),b=reportSchema.parse(req.body),id=randomUUID(),code=randomBytes(32).toString('hex'),now=Date.now(),email=u?.email||b.email||null,db=await pool.getConnection();
  try{await db.beginTransaction();await db.query('INSERT INTO safety_reports(id,reporter_id,reporter_email,receipt_hash,locator,reason,kind,created_ms,updated_ms) VALUES(?,?,?,?,?,?,?,?,?)',[id,u?.id??null,email,digest(code),b.locator,b.reason,b.kind,now,now]);
   if(email)await enqueueMail(db,'report-'+id,email,'Astronivar report received','Report reference: '+id+'\nPrivate status code: '+code+'\nUse the Report & appeal page to check progress. Keep the code private.');await db.commit();
  }catch(e){await db.rollback();throw e;}finally{db.release();}res.status(201).json({id,code});
 }));
 app.post('/api/safety/status',limiter,route(async(req,res)=>{const b=z.object({code:receipt}).strict().parse(req.body),[r]=await pool.query('SELECT id,kind,status,decision,created_ms,updated_ms FROM safety_reports WHERE receipt_hash=?',[digest(b.code)]);need(r,'Report not found',404);res.json(r);}));
 app.get(adminPath,route(async(req,res)=>{
  await ctx.requireAdmin(req);const [privacy,reports,withdrawals,email]=await Promise.all([
   pool.query("SELECT p.*,u.email,u.name FROM privacy_requests p JOIN users u ON u.id=p.user_id ORDER BY FIELD(p.status,'open','review','completed','declined','cancelled'),p.created_ms LIMIT 150"),
   pool.query("SELECT id,reporter_id,reporter_email,locator,reason,kind,status,decision,target_user_id,created_ms,updated_ms FROM safety_reports ORDER BY FIELD(status,'open','review','resolved','dismissed'),created_ms LIMIT 150"),
   pool.query("SELECT w.*,c.name AS campaign_name,u.email FROM withdrawal_requests w JOIN campaigns c ON c.id=w.campaign_id JOIN users u ON u.id=w.payer_id ORDER BY FIELD(w.status,'received','review','completed','declined'),w.requested_ms LIMIT 150"),
   pool.query('SELECT COUNT(*) AS pending FROM legal_mail_outbox WHERE sent_ms IS NULL')
  ]);res.json({privacy,reports,withdrawals,mailReady:mailReady(),pendingMail:Number(email[0].pending)});
 }));
 app.post(adminPath+'/privacy/:id',limiter,route(async(req,res)=>{
  const admin=await ctx.requireAdmin(req),id=uuid.parse(req.params.id),b=privacyDecision.parse(req.body),db=await pool.getConnection();let erased:string|null=null;
  try{await db.beginTransaction();const [r]=await db.query('SELECT * FROM privacy_requests WHERE id=? FOR UPDATE',[id]);need(r&&['open','review'].includes(r.status),'Request not open');
   const [u]=await db.query('SELECT * FROM users WHERE id=? FOR UPDATE',[r.user_id]);need(u,'Account not found',404);
   if(b.erase){
    need(r.kind==='erasure'&&b.status==='completed'&&!u.is_admin&&u.id!==admin.id,'Only reviewed non-admin erasure requests may close accounts');
    const [block]=await db.query("SELECT (EXISTS(SELECT 1 FROM campaigns WHERE created_by=?) OR EXISTS(SELECT 1 FROM campaign_members WHERE user_id=? AND role IN ('gm','assistant_gm')) OR EXISTS(SELECT 1 FROM campaign_billing WHERE payer_id=? AND (state IN ('active','pending') OR paid_until>?)) OR EXISTS(SELECT 1 FROM withdrawal_requests WHERE payer_id=? AND status IN ('received','review'))) AS blocked",[u.id,u.id,u.id,Date.now(),u.id]);
    need(!block.blocked,'Resolve campaign ownership, GM succession, billing and withdrawal obligations first');
    await db.query('DELETE FROM sessions WHERE user_id=?',[u.id]);await db.query('DELETE FROM campaign_members WHERE user_id=?',[u.id]);await db.query('DELETE FROM galaxy_player_mode WHERE user_id=?',[u.id]);await db.query('UPDATE characters SET owner_id=NULL WHERE owner_id=?',[u.id]);
    await db.query('DELETE FROM community_event_players WHERE user_id=?',[u.id]);await db.query('UPDATE safety_reports SET reporter_email=NULL WHERE reporter_id=?',[u.id]);
    await db.query("UPDATE users SET email=?,name='Former player',password_hash=? WHERE id=?",['erased-'+u.id+'@invalid.invalid',await hashPassword(randomBytes(32).toString('hex')),u.id]);
    await db.query("INSERT INTO user_safety(user_id,state) VALUES(?,'erased') ON DUPLICATE KEY UPDATE state='erased'",[u.id]);erased=u.id;
   }else need(!(r.kind==='erasure'&&b.status==='completed'),'Use reviewed account closure for erasure or explain why it is declined');
   await db.query('UPDATE privacy_requests SET status=?,response=?,updated_ms=? WHERE id=?',[b.status,b.response,Date.now(),id]);
   await enqueueMail(db,'privacy-decision-'+id+'-'+b.status,u.email,'Astronivar privacy request decision','Request '+id+'\nStatus: '+b.status+'\n'+b.response+'\nContact info@bendemen.nl to challenge this decision.');await db.commit();
  }catch(e){await db.rollback();throw e;}finally{db.release();}
  if(erased)await ctx.disconnect(erased);res.json({ok:true});
 }));
 app.post(adminPath+'/reports/:id',limiter,route(async(req,res)=>{
  const admin=await ctx.requireAdmin(req),id=uuid.parse(req.params.id),b=decisionSchema.parse(req.body),db=await pool.getConnection();let suspended:string|null=null;
  try{await db.beginTransaction();const [r]=await db.query('SELECT * FROM safety_reports WHERE id=? FOR UPDATE',[id]);need(r&&['open','review'].includes(r.status),'Report not open');
   if(b.action!=='none'){
    const [target]=await db.query('SELECT u.*,s.state FROM users u LEFT JOIN user_safety s ON s.user_id=u.id WHERE u.id=? FOR UPDATE',[b.targetUserId]);need(target&&!target.is_admin&&target.id!==admin.id&&target.state!=='erased','Account action not permitted',403);
    const state=b.action==='suspend'?'suspended':'active';await db.query('INSERT INTO user_safety(user_id,state) VALUES(?,?) ON DUPLICATE KEY UPDATE state=VALUES(state)',[target.id,state]);
    if(state==='suspended'){await db.query('DELETE FROM sessions WHERE user_id=?',[target.id]);suspended=target.id;}
    await enqueueMail(db,'moderation-target-'+id,target.email,'Astronivar account moderation decision','Reference '+id+'\nAccount status: '+state+'\nReason: '+b.response+'\nYou may appeal through the public Report & appeal page or contact info@bendemen.nl.');
   }
   await db.query('UPDATE safety_reports SET status=?,decision=?,target_user_id=?,updated_ms=? WHERE id=?',[b.status,b.response,b.targetUserId??null,Date.now(),id]);
   if(r.reporter_email)await enqueueMail(db,'moderation-report-'+id+'-'+b.status,r.reporter_email,'Astronivar report decision','Reference '+id+'\nStatus: '+b.status+'\n'+b.response+'\nYou may submit an appeal through the public Report & appeal page.');
   await db.commit();
  }catch(e){await db.rollback();throw e;}finally{db.release();}if(suspended)await ctx.disconnect(suspended);res.json({ok:true});
 }));
 app.post(adminPath+'/withdrawals/:id',limiter,route(async(req,res)=>{
  await ctx.requireAdmin(req);const id=uuid.parse(req.params.id),b=z.object({status:z.enum(['review','completed','declined']),response:z.string().trim().min(10).max(2000)}).strict().parse(req.body),db=await pool.getConnection();
  try{await db.beginTransaction();const [r]=await db.query('SELECT w.*,u.email FROM withdrawal_requests w JOIN users u ON u.id=w.payer_id WHERE w.attempt_id=? FOR UPDATE',[id]);need(r&&['received','review'].includes(r.status),'Withdrawal not open');need(b.status==='review'||r.renewal_stopped,'Stop renewal before closing the request');
   await db.query('UPDATE withdrawal_requests SET status=?,response=? WHERE attempt_id=?',[b.status,b.response,id]);
   await enqueueMail(db,'withdrawal-decision-'+id+'-'+b.status,r.email,'Astronivar withdrawal decision','Withdrawal '+id+'\n'+b.status+'\n'+b.response);await db.commit();
  }catch(e){await db.rollback();throw e;}finally{db.release();}res.json({ok:true});
 }));
}
