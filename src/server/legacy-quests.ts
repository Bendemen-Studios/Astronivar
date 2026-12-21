import {randomUUID} from 'node:crypto';
import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {z} from 'zod';
import {pool} from './db.js';
import {transaction} from './asset-routes.js';
import {AssetError} from './asset-rules.js';
import {canPlay,canManage,MAX_CREDITS,type Campaign,type User} from '../shared/model.js';
import {planState} from './plan-db.js';
import type {StoryDraft} from '../shared/story.js';
type Ctx={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string,privateToGm?:boolean,ownerId?:string|null)=>Promise<void>};
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
const uuid=z.string().uuid(),text=(n:number)=>z.string().trim().max(n);
const require=(ok:unknown,msg='Insufficient permissions')=>{if(!ok)throw new AssetError(403,msg);};
async function cycleDay(db:PoolConnection|typeof pool,cid:string){
 const [r]=await db.query('SELECT payload FROM galaxy_cycles WHERE campaign_id=?',[cid]);
 return r?Math.max(1,Number((typeof r.payload==='string'?JSON.parse(r.payload):r.payload).day)||1):1;
}
const decode=(v:any):StoryDraft=>typeof v==='string'?JSON.parse(v):v;
async function character(db:PoolConnection,id:string,cid:string){
 const [r]=await db.query('SELECT id,name,owner_id,status FROM characters WHERE id=? AND campaign_id=? FOR UPDATE',[id,cid]);if(!r)throw new AssetError(404,'Character not found');return r;
}
const own=(r:any,u:User,c:Campaign)=>r.owner_id===u.id||(r.owner_id===null&&canManage(c.role));
async function quest(db:PoolConnection,cid:string,id:string){
 const [row]=await db.query("SELECT * FROM story_entries WHERE id=? AND campaign_id=? AND kind='missions' AND visible FOR UPDATE",[id,cid]);
 if(!row)throw new AssetError(404,'Quest not found');return {row,data:decode(row.data)};
}
export function registerLegacyQuests(app:Express,ctx:Ctx){
 const base='/api/campaigns/:id',guard=async(req:Request)=>{const u=await ctx.requireUser(req);return {u,c:await ctx.campaign(u,req.params.id)};};
 app.get(base+'/quests/:questId/party',route(async(req,res)=>{
  const {c}=await guard(req),id=uuid.parse(req.params.questId);
  const rows=await pool.query("SELECT id FROM story_entries WHERE id=? AND campaign_id=? AND kind='missions' AND visible",[id,c.id]);if(!rows.length)throw new AssetError(404,'Quest not found');
  const party=await pool.query("SELECT p.user_id AS userId,c.name AS characterName,u.name AS userName FROM quest_participants p JOIN characters c ON c.id=p.character_id JOIN users u ON u.id=p.user_id JOIN campaign_members m ON m.campaign_id=c.campaign_id AND m.user_id=p.user_id WHERE p.quest_id=? AND c.owner_id=p.user_id AND c.status='active' AND m.role<>'spectator' ORDER BY p.joined_at",[id]);
  const contributions=await pool.query('SELECT q.id,q.user_id AS userId,u.name AS userName,q.objective_index AS objectiveIndex,q.objective_text AS objectiveText,q.description,q.created_at AS createdAt FROM quest_contributions q JOIN users u ON u.id=q.user_id WHERE quest_id=? ORDER BY q.created_at DESC LIMIT 100',[id]);
  res.json({party,contributions});
 }));
 app.post(base+'/quests/:questId/party',route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.questId),b=z.object({characterId:uuid}).strict().parse(req.body);require(canPlay(c.role));
  await transaction(c.id,async db=>{
   const {data}=await quest(db,c.id,id);require(data.status==='active','Quest is not active');
   const ch=await character(db,b.characterId,c.id);require(ch.owner_id===u.id&&ch.status==='active','Choose your own active character');
   await db.query('INSERT INTO quest_participants(quest_id,user_id,character_id) VALUES(?,?,?) ON DUPLICATE KEY UPDATE character_id=VALUES(character_id)',[id,u.id,ch.id]);
  });await ctx.notify(c.id);res.json({ok:true});
 }));
 app.delete(base+'/quests/:questId/party',route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.questId);
  await transaction(c.id,async db=>{await quest(db,c.id,id);await db.query('DELETE FROM quest_participants WHERE quest_id=? AND user_id=?',[id,u.id]);});await ctx.notify(c.id);res.json({ok:true});
 }));
 app.post(base+'/quests/:questId/contribute',route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.questId),b=z.object({revision:z.number().int().positive(),objective:z.number().int().min(0).max(29),description:text(1000).min(1)}).strict().parse(req.body);require(canPlay(c.role));
  await transaction(c.id,async db=>{
   const {row,data}=await quest(db,c.id,id);require(data.status==='active','Quest is not active');if(Number(row.revision)!==b.revision)throw new AssetError(409,'Quest changed; reload');
   const obj=data.objectives[b.objective];if(!obj||obj.done)throw new AssetError(409,'Objective already resolved or missing');
   const participants=await db.query("SELECT p.user_id FROM quest_participants p JOIN characters ch ON ch.id=p.character_id JOIN campaign_members m ON m.campaign_id=ch.campaign_id AND m.user_id=p.user_id WHERE p.quest_id=? AND ch.owner_id=p.user_id AND ch.status='active' AND m.role<>'spectator'",[id]);
   require(participants.some((p:any)=>p.user_id===u.id),'Join this quest first');
   const existing=await db.query('SELECT id FROM quest_contributions WHERE quest_id=? AND user_id=? AND objective_index=? AND objective_text=?',[id,u.id,b.objective,obj.text]);
   if(existing.length)throw new AssetError(409,'You already contributed to this objective');
   await db.query('INSERT INTO quest_contributions(id,quest_id,user_id,objective_index,objective_text,description) VALUES(?,?,?,?,?,?)',[randomUUID(),id,u.id,b.objective,obj.text,b.description]);
   const p=await planState(db,c.id);
   if(p.automatic){
    const reports=await db.query('SELECT DISTINCT user_id FROM quest_contributions WHERE quest_id=? AND objective_index=? AND objective_text=?',[id,b.objective,obj.text]);
    if(participants.every((p:any)=>reports.some((r:any)=>r.user_id===p.user_id))){
     obj.done=true;if(data.objectives.every(o=>o.done))data.status='completed';
     await db.query('UPDATE story_entries SET data=?,revision=revision+1 WHERE id=?',[JSON.stringify(data),id]);
    }
   }
  });await ctx.notify(c.id);res.json({ok:true});
 }));
 app.get(base+'/legacy',route(async(req,res)=>{
  const {u,c}=await guard(req);require(canPlay(c.role));
  const rows=await pool.query("SELECT ch.id,ch.name,ch.career,ch.status,ch.owner_id AS ownerId,l.age_years AS age,l.auto_age AS autoAge,l.age_day AS ageDay,l.social_status AS socialStatus,l.family_name AS familyName,l.heir_id AS heirId,l.notes,l.estate_completed AS estateCompleted,l.revision FROM characters ch LEFT JOIN character_legacy l ON l.character_id=ch.id WHERE ch.campaign_id=? AND (ch.owner_id=? OR (? AND ch.owner_id IS NULL)) ORDER BY ch.name",[c.id,u.id,canManage(c.role)]);
  const day=await cycleDay(pool,c.id);
  const ids=new Set(rows.map((r:any)=>r.id));
  const rel=await pool.query('SELECT id,character_id AS characterId,related_id AS relatedId,kind FROM legacy_relationships WHERE campaign_id=?',[c.id]);
  const eventLinks=await pool.query("SELECT l.character_id AS characterId,l.event_key AS eventKey,l.relationship,p.avatar_name AS avatarName,p.avatar_role AS role,JSON_UNQUOTE(JSON_EXTRACT(e.payload,'$.title')) AS title,e.finished FROM community_event_legacy l JOIN community_event_players p ON p.event_key=l.event_key AND p.user_id=l.user_id JOIN community_events e ON e.event_key=l.event_key JOIN characters ch ON ch.id=l.character_id WHERE l.user_id=? AND ch.owner_id=? AND ch.campaign_id=? ORDER BY l.event_key DESC",[u.id,u.id,c.id]);
  res.json({eventLinks,characters:rows.map((r:any)=>({...r,age:Math.min(10000,(r.age??18)+(r.autoAge&&r.status==='active'?Math.floor(Math.max(0,day-Number(r.ageDay||1))/365):0)),autoAge:!!r.autoAge,socialStatus:r.socialStatus??'',familyName:r.familyName??'',notes:r.notes??'',revision:Number(r.revision||0),estateCompleted:!!r.estateCompleted})),relationships:rel.filter((r:any)=>ids.has(r.characterId)&&ids.has(r.relatedId))});
 }));
 app.put(base+'/legacy/:characterId',route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.characterId),b=z.object({revision:z.number().int().nonnegative(),age:z.number().int().min(0).max(10000),autoAge:z.boolean(),socialStatus:text(100),familyName:text(100),heirId:uuid.nullable(),notes:text(4000)}).strict().parse(req.body);require(canPlay(c.role));
  await transaction(c.id,async db=>{
   const ch=await character(db,id,c.id);require(own(ch,u,c));
   const [old]=await db.query('SELECT revision,estate_completed FROM character_legacy WHERE character_id=? FOR UPDATE',[id]);
   if(Number(old?.revision||0)!==b.revision||old?.estate_completed)throw new AssetError(409,'Legacy changed or estate completed');
   if(b.heirId){const heir=await character(db,b.heirId,c.id);require(heir.id!==id&&heir.owner_id===ch.owner_id&&heir.status==='active'&&own(heir,u,c),'Choose another active character you control');}
   await db.query('INSERT INTO character_legacy(character_id,age_years,auto_age,age_day,social_status,family_name,heir_id,notes) VALUES(?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE age_years=VALUES(age_years),auto_age=VALUES(auto_age),age_day=VALUES(age_day),social_status=VALUES(social_status),family_name=VALUES(family_name),heir_id=VALUES(heir_id),notes=VALUES(notes),revision=revision+1',[id,b.age,b.autoAge,await cycleDay(db,c.id),b.socialStatus,b.familyName,b.heirId,b.notes]);
  });await ctx.notify(c.id,true,u.id);res.json({ok:true});
 }));
 app.post(base+'/legacy/relationships',route(async(req,res)=>{
  const {u,c}=await guard(req),b=z.object({characterId:uuid,relatedId:uuid,kind:z.enum(['partner','parent','child','sibling','relative','friend','rival'])}).strict().parse(req.body);require(canPlay(c.role));
  await transaction(c.id,async db=>{
   const a=await character(db,b.characterId,c.id),other=await character(db,b.relatedId,c.id);require(a.id!==other.id&&own(a,u,c)&&own(other,u,c),'Only link characters you control');
   const [exists]=await db.query('SELECT id FROM legacy_relationships WHERE campaign_id=? AND ((character_id=? AND related_id=?) OR (character_id=? AND related_id=?))',[c.id,a.id,other.id,other.id,a.id]);if(exists)throw new AssetError(409,'Relationship already exists');
   await db.query('INSERT INTO legacy_relationships(id,campaign_id,character_id,related_id,kind) VALUES(?,?,?,?,?)',[randomUUID(),c.id,a.id,other.id,b.kind]);
  });await ctx.notify(c.id,true,u.id);res.json({ok:true});
 }));
 app.delete(base+'/legacy/relationships/:relationId',route(async(req,res)=>{
  const {u,c}=await guard(req);require(canPlay(c.role));
  await transaction(c.id,async db=>{const [r]=await db.query('SELECT * FROM legacy_relationships WHERE id=? AND campaign_id=?',[uuid.parse(req.params.relationId),c.id]);if(!r)throw new AssetError(404,'Relationship not found');require(own(await character(db,r.character_id,c.id),u,c)&&own(await character(db,r.related_id,c.id),u,c));await db.query('DELETE FROM legacy_relationships WHERE id=?',[r.id]);});
  await ctx.notify(c.id,true,u.id);res.json({ok:true});
 }));
 app.post(base+'/legacy/:characterId/retire',route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.characterId);z.object({confirm:z.literal(true)}).strict().parse(req.body);require(canPlay(c.role));
  await transaction(c.id,async db=>{
   const ch=await character(db,id,c.id);require(own(ch,u,c)&&ch.status==='active','Choose your own active character');
   const [l]=await db.query('SELECT age_years,auto_age,age_day FROM character_legacy WHERE character_id=?',[id]);
   if(l?.auto_age){const age=Math.min(10000,Number(l.age_years)+Math.floor(Math.max(0,(await cycleDay(db,c.id))-Number(l.age_day))/365));await db.query('UPDATE character_legacy SET age_years=?,auto_age=FALSE,revision=revision+1 WHERE character_id=?',[age,id]);}
   await db.query("UPDATE characters SET status='retired',revision=revision+1 WHERE id=?",[id]);
  });await ctx.notify(c.id,true,u.id);res.json({ok:true});
 }));
 app.post(base+'/legacy/:characterId/inherit',route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.characterId);z.object({confirm:z.literal(true)}).strict().parse(req.body);require(canPlay(c.role));
  await transaction(c.id,async db=>{
   const ch=await character(db,id,c.id);require(own(ch,u,c)&&ch.status!=='active','Retire the character first');
   const [l]=await db.query('SELECT * FROM character_legacy WHERE character_id=? FOR UPDATE',[id]);if(!l?.heir_id||l.estate_completed)throw new AssetError(409,'Estate not available');
   const heir=await character(db,l.heir_id,c.id);require(heir.id!==id&&heir.owner_id===ch.owner_id&&heir.status==='active'&&own(heir,u,c),'Heir must be an active character of the same owner');
   await db.query('INSERT IGNORE INTO character_wallets(character_id,campaign_id) VALUES(?,?),(?,?)',[id,c.id,heir.id,c.id]);
   const wallets=await db.query('SELECT character_id,balance FROM character_wallets WHERE character_id IN (?,?) FOR UPDATE',[id,heir.id]);
   const balance=Number(wallets.find((r:any)=>r.character_id===id)?.balance||0),target=Number(wallets.find((r:any)=>r.character_id===heir.id)?.balance||0);
   if(balance+target>MAX_CREDITS)throw new AssetError(409,'Heir balance would exceed maximum');
   if(balance){await db.query('UPDATE character_wallets SET balance=0 WHERE character_id=?',[id]);await db.query('UPDATE character_wallets SET balance=? WHERE character_id=?',[balance+target,heir.id]);await db.query("INSERT INTO credit_transactions(campaign_id,request_id,actor_id,kind,from_ref,to_ref,from_name,to_name,amount,from_balance,to_balance,note) VALUES(?,?,?,'transfer',?,?,?,?,?,?,?,?)",[c.id,randomUUID(),u.id,id,heir.id,ch.name,heir.name,balance,0,balance+target,'Legacy inheritance']);}
   const items=await db.query('SELECT id,name,quantity FROM inventory_items WHERE campaign_id=? AND character_id=? FOR UPDATE',[c.id,id]);
   for(const item of items){await db.query('UPDATE inventory_items SET character_id=?,equipped=0,revision=revision+1 WHERE id=?',[heir.id,item.id]);await db.query("INSERT INTO inventory_events(campaign_id,actor_id,item_id,item_name,action,from_ref,to_ref,quantity,details) VALUES(?,?,?,?,'transfer',?,?,?,?)",[c.id,u.id,item.id,item.name,id,heir.id,item.quantity,JSON.stringify({legacy:true})]);}
   await db.query('UPDATE businesses SET owner_character_id=?,revision=revision+1 WHERE campaign_id=? AND owner_character_id=?',[heir.id,c.id,id]);
   await db.query('UPDATE ships SET owner_character_id=?,revision=revision+1 WHERE campaign_id=? AND owner_character_id=?',[heir.id,c.id,id]);
   await db.query('UPDATE character_legacy SET estate_completed=TRUE,revision=revision+1 WHERE character_id=?',[id]);
   await db.query('INSERT INTO campaign_events(id,campaign_id,actor_id,message,private_to_gm) VALUES(?,?,?,?,TRUE)',[randomUUID(),c.id,u.id,'Estate transferred from '+ch.name+' to '+heir.name]);
  });await ctx.notify(c.id,true,u.id);res.json({ok:true});
 }));
}
