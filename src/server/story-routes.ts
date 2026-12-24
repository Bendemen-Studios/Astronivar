import {applyDamage} from './progression-rules.js';
import type {Sheet} from '../shared/model.js';
import {planState} from './plan-db.js';
import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {randomUUID,randomInt} from 'node:crypto';
import {z} from 'zod';
import {pool} from './db.js';
import {projectWorld} from './world-rules.js';
import type {WorldState} from '../shared/world.js';
import {settingCatalog,type CatalogEntry} from '../shared/catalog.js';
import {canManage,canPlay,type Campaign,type User,type RollRecord,type NumericResult,type NarrativeResult,type RollSource} from '../shared/model.js';
import type {StoryEntry,StoryKind,StoryDraft,BattleState,Encounter,SessionReport} from '../shared/story.js';
import {storyKind,storySchema,revision,reportSchema,encounterSchema,battleAction,attackResult,freeCell,inGrid,sameCell,moveDistance,advanceTurn,projectEncounter,publicStory,importSchema,catalogKey} from './story-rules.js';
type Context={requireUser:(r:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string,privateToGm?:boolean)=>Promise<void>;fail:(status:number,message:string)=>never};
const query=(sql:string,args:unknown[]=[])=>pool.query(sql,args);
const route=(fn:(r:Request,s:Response)=>Promise<void>)=>(r:Request,s:Response,n:NextFunction)=>void fn(r,s).catch(n);
const json=<T>(v:unknown):T=>typeof v==='string'?JSON.parse(v):v as T;
const storyRow=(r:any):StoryEntry=>({...json<StoryDraft>(r.data),id:r.id,kind:r.kind,visible:!!r.visible,revision:Number(r.revision),updatedAt:r.updated_at});
const battleRow=(r:any):Encounter=>({...json<BattleState>(r.state),id:r.id,revision:Number(r.revision),startedAt:r.started_at});
const catalogRow=(r:any):CatalogEntry=>({id:r.id,kind:r.kind,name:r.name,category:r.category,model:r.model,source:r.source});

async function getStories(campaignId:string,kind:StoryKind,gm:boolean){return (await query('SELECT * FROM story_entries WHERE campaign_id=? AND kind=? AND (visible=TRUE OR ?=TRUE) ORDER BY updated_at DESC,id',[campaignId,kind,gm])).map(storyRow).map((e:StoryEntry)=>gm?e:publicStory(e));}
async function activeBattle(campaignId:string):Promise<Encounter|null>{const rows=await query('SELECT * FROM encounters WHERE active_campaign=?',[campaignId]);return rows.length?battleRow(rows[0]):null;}
function rollRow(r:any):RollRecord{
 const result=json<(NumericResult|NarrativeResult)&{source?:RollSource}>(r.result);
 const base={source:result.source==='manual'?'manual' as const:'digital' as const,id:String(r.id),actor:r.actor,characterName:r.character_name,formula:r.formula,note:r.note,visibility:'public' as const,createdAt:r.created_at};
 return result.kind==='narrative'?{...result,...base}:{...base,kind:'numeric',groups:result.groups,modifier:result.modifier,total:Number(r.total),...(result.difficulty===undefined?{}:{difficulty:result.difficulty,passed:result.passed})};
}
export function registerStoryRoutes(app:Express,ctx:Context){
 const path='/api/campaigns/:id';
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req);const c=await ctx.campaign(u,req.params.id);return {u,c,gm:canManage(c.role)};};
 function requireGm(gm:boolean){if(!gm)ctx.fail(403,'Insufficient permissions');}
 async function tx<T>(campaignId:string,fn:(conn:PoolConnection)=>Promise<T>){const conn=await pool.getConnection();try{await conn.beginTransaction();await conn.query('SELECT id FROM campaigns WHERE id=? FOR UPDATE',[campaignId]);const r=await fn(conn);await conn.commit();return r;}catch(e){await conn.rollback();throw e;}finally{conn.release();}}
 async function log(conn:PoolConnection,c:Campaign,u:User,message:string,priv=false){await conn.query('INSERT INTO campaign_events(id,campaign_id,actor_id,message,private_to_gm) VALUES(?,?,?,?,?)',[randomUUID(),c.id,u.id,message.slice(0,500),priv]);}
 app.get(path+'/story/:kind',route(async(req,res)=>{const {c,gm}=await guard(req);res.json(await getStories(c.id,storyKind.parse(req.params.kind),gm));}));
 app.post(path+'/story/:kind',route(async(req,res)=>{
  const {c,u,gm}=await guard(req);requireGm(gm);const kind=storyKind.parse(req.params.kind),data=storySchema.parse(req.body),id=randomUUID();
  await tx(c.id,async conn=>{await conn.query('INSERT INTO story_entries(id,campaign_id,kind,visible,data) VALUES(?,?,?,?,?)',[id,c.id,kind,data.visible,JSON.stringify(data)]);await log(conn,c,u,kind+': '+data.name+' created',!data.visible);});
  await ctx.notify(c.id);res.status(201).json({id,revision:1});
 }));
 app.patch(path+'/story/:kind/:entryId',route(async(req,res)=>{
  const {c,u,gm}=await guard(req);requireGm(gm);const kind=storyKind.parse(req.params.kind),b=z.object({revision,data:storySchema}).strict().parse(req.body);
  await tx(c.id,async conn=>{
   const rows=await conn.query('SELECT * FROM story_entries WHERE id=? AND campaign_id=? AND kind=? FOR UPDATE',[req.params.entryId,c.id,kind]);
   if(!rows.length)ctx.fail(404,'Entry not found');const old=storyRow(rows[0]);if(old.revision!==b.revision)ctx.fail(409,'Record changed; reload before editing');
   await conn.query('UPDATE story_entries SET visible=?,data=?,revision=revision+1 WHERE id=?',[b.data.visible,JSON.stringify(b.data),old.id]);
   const detail=kind==='factions'&&old.reputation!==b.data.reputation?' · reputation '+old.reputation+' → '+b.data.reputation:kind==='missions'&&old.status!==b.data.status?' · '+old.status+' → '+b.data.status:' updated';
   await log(conn,c,u,kind+': '+b.data.name+detail,!b.data.visible);
  });
  await ctx.notify(c.id);res.json({ok:true});
 }));
 app.delete(path+'/story/:kind/:entryId',route(async(req,res)=>{
  const {c,u,gm}=await guard(req);requireGm(gm);const kind=storyKind.parse(req.params.kind),b=z.object({revision}).strict().parse(req.body);
  await tx(c.id,async conn=>{const rows=await conn.query('SELECT * FROM story_entries WHERE id=? AND campaign_id=? AND kind=? FOR UPDATE',[req.params.entryId,c.id,kind]);if(!rows.length)ctx.fail(404,'Entry not found');const old=storyRow(rows[0]);if(old.revision!==b.revision)ctx.fail(409,'Record changed; reload before editing');await conn.query('DELETE FROM story_entries WHERE id=?',[old.id]);await log(conn,c,u,kind+': '+old.name+' deleted',!old.visible);});
  await ctx.notify(c.id);res.json({ok:true});
 }));
 app.get(path+'/encounter',route(async(req,res)=>{
  const {c,u,gm}=await guard(req);
  const rows=await query('SELECT id,name,owner_id FROM characters WHERE campaign_id=? AND status=\'active\' AND (?=TRUE OR (?=TRUE AND owner_id=?)) ORDER BY name',[c.id,gm,c.role==='player',u.id]);
  const owned=new Set<string>(rows.filter((r:any)=>c.role==='player'&&r.owner_id===u.id).map((r:any)=>r.id));
  const encounter=await activeBattle(c.id);
  res.json({automatic:(await planState(pool,c.id)).automatic,encounter:encounter?projectEncounter(encounter,gm,owned):null,characters:rows.map((r:any)=>({id:r.id,name:r.name})),npcs:gm?(await getStories(c.id,'npcs',true)).map((r:StoryEntry)=>({id:r.id,name:r.name})):[]});
 }));
 app.post(path+'/encounter',route(async(req,res)=>{
  const {c,u,gm}=await guard(req);requireGm(gm);const b=encounterSchema.parse(req.body),id=randomUUID();
  await tx(c.id,async conn=>{const rows=await conn.query('SELECT id FROM encounters WHERE active_campaign=?',[c.id]);if(rows.length)ctx.fail(409,'An encounter is already active');
   const state:BattleState={...b,round:1,turnId:null,movesLeft:0,tokens:[],blocked:[],actions:[]};
   await conn.query('INSERT INTO encounters(id,campaign_id,state) VALUES(?,?,?)',[id,c.id,JSON.stringify(state)]);await log(conn,c,u,'Encounter started: '+b.name);
  });
  await ctx.notify(c.id);res.status(201).json({id});
 }));
 app.post(path+'/encounter/:encounterId/action',route(async(req,res)=>{
  const {c,u,gm}=await guard(req);if(!canPlay(c.role))ctx.fail(403,'Insufficient permissions');
  const b=battleAction.parse(req.body);
  await tx(c.id,async conn=>{
   const rows=await conn.query('SELECT * FROM encounters WHERE id=? AND active_campaign=? FOR UPDATE',[req.params.encounterId,c.id]);if(!rows.length)ctx.fail(404,'Encounter not found');
   const e=battleRow(rows[0]);if(e.revision!==b.revision)ctx.fail(409,'Encounter changed; try again');
   const {id,revision:rev,startedAt,...s}=e;
   const tokenFor=(id:string)=>{const token=s.tokens.find(t=>t.id===id);if(!token)ctx.fail(404,'Token not found');return token!;};
   async function control(id:string){const t=tokenFor(id);if(gm)return t;if(t.hidden||!t.characterId||s.turnId!==id||t.hp<=0)ctx.fail(403,'Not your turn');const chars=await conn.query('SELECT id FROM characters WHERE campaign_id=? AND id=? AND owner_id=? AND status=\'active\'',[c.id,t.characterId,u.id]);if(!chars.length)ctx.fail(403,'Not your token');return t;}
   async function validateToken(token:typeof s.tokens[number],except?:string){
    if(!freeCell(s,token,except))ctx.fail(400,'Cell is blocked or occupied');
    if(token.characterId){const chars=await conn.query('SELECT id FROM characters WHERE campaign_id=? AND id=? AND status=\'active\'',[c.id,token.characterId]);if(!chars.length)ctx.fail(400,'Character must be active in this campaign');if(s.tokens.some(t=>t.id!==except&&t.characterId===token.characterId))ctx.fail(409,'Character already has a token');}
   }
   async function persistDamage(target:typeof s.tokens[number],damage:number){
    if(!s.progressionLinked||!target.characterId||damage<=0)return;
    const [ch]=await conn.query("SELECT sheet FROM characters WHERE campaign_id=? AND id=? AND status='active' FOR UPDATE",[c.id,target.characterId]);if(!ch)return;
    const before=json<Sheet>(ch.sheet),after=applyDamage(before,damage);if(after===before)return;
    await conn.query('UPDATE characters SET sheet=?,revision=revision+1 WHERE campaign_id=? AND id=?',[JSON.stringify(after),c.id,target.characterId]);
   }
   if(b.action==='add'){
    requireGm(gm);if(s.tokens.length>=80)ctx.fail(400,'Token limit reached');const t={...b.token,id:randomUUID()};await validateToken(t);s.tokens.push(t);if(!s.turnId)advanceTurn(s);
   }else if(b.action==='edit'){
    requireGm(gm);const old=tokenFor(b.id),t={...b.token,id:old.id};await validateToken(t,old.id);s.tokens=s.tokens.map(x=>x.id===t.id?t:x);if(s.turnId===t.id&&t.hp===0)advanceTurn(s);else if(s.turnId===t.id)s.movesLeft=Math.min(s.movesLeft,t.move);else if(!s.turnId)advanceTurn(s);
   }else if(b.action==='remove'){
    requireGm(gm);tokenFor(b.id);if(s.turnId===b.id)advanceTurn(s);s.tokens=s.tokens.filter(t=>t.id!==b.id);if(s.turnId===b.id){s.turnId=null;s.movesLeft=0;}
   }else if(b.action==='terrain'){
    requireGm(gm);if(!inGrid(s,b.cell)||s.tokens.some(t=>sameCell(t,b.cell)))ctx.fail(400,'Invalid terrain cell');s.blocked=s.blocked.filter(x=>!sameCell(x,b.cell));if(b.blocked)s.blocked.push(b.cell);
   }else if(b.action==='move'){
    const token=await control(b.id);if(!freeCell(s,b.to,token.id))ctx.fail(400,'Cell is blocked or occupied');
    if(!gm){const distance=moveDistance(s,token,b.to);if(distance===null||distance>s.movesLeft)ctx.fail(400,'Destination outside remaining movement');s.movesLeft-=distance!;}
    Object.assign(token,b.to);
   }else if(b.action==='declare'){
    const token=await control(b.id);const declaration={id:randomUUID(),tokenId:token.id,name:token.name,text:b.text,round:s.round,hidden:token.hidden};s.actions=[...(s.actions||[]),declaration].slice(-50);await log(conn,c,u,'Encounter action: '+token.name+' · '+b.text,token.hidden);
   }else if(b.action==='attack'){
    const actor=await control(b.id),target=tokenFor(b.targetId);if(!gm&&target.hidden)ctx.fail(404,'Token not found');if(!gm&&target.team!=='enemy')ctx.fail(403,'Choose an enemy token');
    let result;try{result=attackResult(s,actor,target);}catch(err){ctx.fail(400,err instanceof Error?err.message:'Attack unavailable');}
    await persistDamage(target,target.hp-result!.remaining);target.hp=result!.remaining;s.attacked=true;
    const text='Attack against '+target.name+' · d20 '+result!.face+' → '+result!.total+' · '+(result!.hit?result!.damage+' damage':'miss');
    const hidden=actor.hidden||target.hidden;s.actions=[...(s.actions||[]),{id:randomUUID(),tokenId:actor.id,name:actor.name,text,round:s.round,hidden}].slice(-50);await log(conn,c,u,text,hidden);
   }else if(b.action==='auto-turn'){
    if(!(await planState(conn,c.id)).automatic)ctx.fail(403,'Automatic encounters require an active AI plan');
    const actor=s.tokens.find(t=>t.id===s.turnId);if(!actor||actor.team!=='enemy'||actor.hp<=0||actor.hidden)ctx.fail(409,'No automatic enemy turn available');
    const targets=s.tokens.filter(t=>t.team==='player'&&t.hp>0&&!t.hidden).sort((a,b)=>Math.abs(a.x-actor!.x)+Math.abs(a.y-actor!.y)-Math.abs(b.x-actor!.x)-Math.abs(b.y-actor!.y));const target=targets[0];
    let text='Enemy waits';if(target){let result:ReturnType<typeof attackResult>|undefined;try{result=attackResult(s,actor!,target);}catch{}if(result){await persistDamage(target,target.hp-result.remaining);target.hp=result.remaining;text='Enemy attack against '+target.name+' · d20 '+result.face+' · '+(result.hit?result.damage+' damage':'miss');}else{
     const options=[{x:actor!.x+1,y:actor!.y},{x:actor!.x-1,y:actor!.y},{x:actor!.x,y:actor!.y+1},{x:actor!.x,y:actor!.y-1}].filter(p=>freeCell(s,p)&&Math.abs(p.x-target.x)+Math.abs(p.y-target.y)<Math.abs(actor!.x-target.x)+Math.abs(actor!.y-target.y));if(options.length&&s.movesLeft>0){Object.assign(actor!,options[0]);text='Enemy advances';}
    }}
    s.actions=[...(s.actions||[]),{id:randomUUID(),tokenId:actor!.id,name:actor!.name,text,round:s.round,hidden:false}].slice(-50);await log(conn,c,u,text);advanceTurn(s);
   }else if(b.action==='initiative'){
    requireGm(gm);for(const token of s.tokens)token.initiative=randomInt(1,21);s.round=1;s.turnId=null;advanceTurn(s);
   }else if(b.action==='reset'){
    requireGm(gm);s.round=1;s.turnId=null;advanceTurn(s);
   }else if(b.action==='advance'){
    if(!gm){if(!s.turnId)ctx.fail(403,'Not your turn');await control(s.turnId!);}advanceTurn(s);
   }else if(b.action==='end'){
    if(!gm){const plan=await planState(conn,c.id);if(!plan.automatic||!s.progressionLinked||!s.tokens.some(t=>t.team==='enemy')||!s.tokens.some(t=>t.team==='player')||(s.tokens.some(t=>t.team==='enemy'&&t.hp>0)&&s.tokens.some(t=>t.team==='player'&&t.hp>0)))ctx.fail(403,'Only a finished automatic encounter can be ended');}await conn.query('UPDATE encounters SET ended_at=UTC_TIMESTAMP(3),revision=revision+1 WHERE id=?',[id]);await log(conn,c,u,'Encounter ended: '+s.name+' · round '+s.round);return;
   }
   await conn.query('UPDATE encounters SET state=?,revision=revision+1 WHERE id=?',[JSON.stringify(s),id]);
  });
  await ctx.notify(c.id);res.json({ok:true});
 }));
 app.delete(path+'/history/encounters/:entryId',route(async(req,res)=>{
  const {c,gm}=await guard(req);requireGm(gm);const id=z.string().uuid().parse(req.params.entryId);
  await tx(c.id,async db=>{const r=await db.query('DELETE FROM encounters WHERE campaign_id=? AND id=?',[c.id,id]);if(!r.affectedRows)ctx.fail(404,'Encounter not found');});
  await ctx.notify(c.id);res.json({ok:true});
 }));
 app.delete(path+'/history/sessions/:entryId',route(async(req,res)=>{
  const {c,gm}=await guard(req);requireGm(gm);const id=z.string().uuid().parse(req.params.entryId);
  await tx(c.id,async db=>{const [session]=await db.query('SELECT ended_at FROM live_sessions WHERE campaign_id=? AND id=? FOR UPDATE',[c.id,id]);if(!session)ctx.fail(404,'Session not found');if(!session.ended_at)ctx.fail(409,'End the live session before deleting it');await db.query('DELETE FROM live_sessions WHERE campaign_id=? AND id=?',[c.id,id]);});
  await ctx.notify(c.id);res.json({ok:true});
 }));
 app.get(path+'/history',route(async(req,res)=>{
  const {c,gm}=await guard(req),page=z.coerce.number().int().min(0).max(10000).default(0).parse(req.query.page),limit=30,offset=page*limit;
  const sessions=await query('SELECT l.id,l.title,l.mode,l.started_at,l.ended_at,r.summary,r.gm_notes,r.published,r.revision,(SELECT COUNT(*) FROM dice_rolls d WHERE d.campaign_id=l.campaign_id AND d.visibility=\'public\' AND d.created_at>=l.started_at AND (l.ended_at IS NULL OR d.created_at<=l.ended_at)) AS roll_count FROM live_sessions l LEFT JOIN session_reports r ON r.session_id=l.id WHERE l.campaign_id=? ORDER BY l.started_at DESC,l.id DESC LIMIT ? OFFSET ?',[c.id,limit+1,offset]);
  const events=await query('SELECT e.id,e.message,u.name AS actor,e.private_to_gm,e.created_at FROM campaign_events e JOIN users u ON e.actor_id=u.id WHERE e.campaign_id=? AND (e.private_to_gm=FALSE OR ?=TRUE) ORDER BY e.created_at DESC,e.id DESC LIMIT ? OFFSET ?',[c.id,gm,limit+1,offset]);
  const encounters=await query('SELECT id,state,started_at,ended_at FROM encounters WHERE campaign_id=? ORDER BY started_at DESC,id DESC LIMIT ? OFFSET ?',[c.id,limit+1,offset]);
  const reports:SessionReport[]=sessions.slice(0,limit).map((r:any)=>({id:r.id,title:r.title,mode:r.mode,startedAt:r.started_at,endedAt:r.ended_at,summary:gm||r.published?r.summary||'':'',gmNotes:gm?r.gm_notes||'':'',published:!!r.published,revision:gm?Number(r.revision||0):0,rollCount:Number(r.roll_count)}));
  res.json({sessions:reports,events:events.slice(0,limit).map((r:any)=>({id:r.id,message:r.message,actor:r.actor,privateToGm:!!r.private_to_gm,createdAt:r.created_at})),encounters:encounters.slice(0,limit).map((r:any)=>({id:r.id,name:json<BattleState>(r.state).name,round:json<BattleState>(r.state).round,startedAt:r.started_at,endedAt:r.ended_at})),nextPage:[sessions,events,encounters].some(x=>x.length>limit)?page+1:null});
 }));
 app.put(path+'/history/:sessionId/report',route(async(req,res)=>{
  const {c,u,gm}=await guard(req);requireGm(gm);const b=reportSchema.parse(req.body);
  await tx(c.id,async conn=>{
   const sessions=await conn.query('SELECT id FROM live_sessions WHERE campaign_id=? AND id=? FOR UPDATE',[c.id,req.params.sessionId]);if(!sessions.length)ctx.fail(404,'Session not found');
   const id=sessions[0].id,old=await conn.query('SELECT revision FROM session_reports WHERE session_id=? FOR UPDATE',[id]);if(Number(old[0]?.revision||0)!==b.revision)ctx.fail(409,'Report changed; reload before editing');
   if(old.length)await conn.query('UPDATE session_reports SET summary=?,gm_notes=?,published=?,revision=revision+1 WHERE session_id=?',[b.summary,b.gmNotes,b.published,id]);
   else await conn.query('INSERT INTO session_reports(session_id,summary,gm_notes,published) VALUES(?,?,?,?)',[id,b.summary,b.gmNotes,b.published]);
   await log(conn,c,u,'Session report updated',!b.published);
  });
  await ctx.notify(c.id);res.json({ok:true});
 }));
 app.get(path+'/table',route(async(req,res)=>{
  const {c}=await guard(req),encounter=await activeBattle(c.id);
  const sessions=await query('SELECT title,mode FROM live_sessions WHERE active_campaign=?',[c.id]);
  const rows=await query("SELECT CAST(d.id AS CHAR) AS id,d.character_name,d.formula,d.note,d.created_at,d.result,d.total,u.name AS actor FROM dice_rolls d JOIN users u ON d.actor_id=u.id WHERE d.campaign_id=? AND d.visibility='public' ORDER BY d.id DESC LIMIT 8",[c.id]);
  const [map]=await query("SELECT p.location_id,p.payload,p.revision,l.name FROM planetary_maps p JOIN galaxy_locations l ON l.id=p.location_id AND l.campaign_id=p.campaign_id WHERE p.campaign_id=? AND l.hidden=FALSE AND l.archived=FALSE AND l.name=? LIMIT 1",[c.id,c.location]);
  const mapState=map?json<WorldState>(map.payload):null;
  if(mapState){const active=await query("SELECT id,name FROM characters WHERE campaign_id=? AND status='active'",[c.id]);mapState.tokens=mapState.tokens.filter(t=>active.some((r:any)=>r.id===t.characterId));}
  const world=mapState?{...projectWorld(mapState,false,new Set()),revision:Number(map.revision),locationId:map.location_id,locationName:map.name,current:true,canManage:false,automatic:false,canExplore:false,characters:[],local:{businesses:[],markets:[]},presence:[],rewards:[]}:null;
  res.json({world,campaign:{name:c.name,location:c.location,galaxyDate:c.galaxyDate,chapter:c.chapter},session:sessions[0]||null,encounter:encounter?projectEncounter(encounter,false,new Set(),true):null,missions:(await getStories(c.id,'missions',false)).filter((m:StoryEntry)=>m.status==='active'),rolls:rows.map(rollRow)});
 }));
 app.get(path+'/catalog',route(async(req,res)=>{const {c}=await guard(req);res.json((await query('SELECT id,kind,name,category,model,source FROM campaign_catalog WHERE campaign_id=? ORDER BY name,id',[c.id])).map(catalogRow));}));
 app.post(path+'/catalog/import',route(async(req,res)=>{
  const {c,u,gm}=await guard(req);requireGm(gm);const b=importSchema.parse(req.body);
  const result=await tx(c.id,async conn=>{
   const bundledKeys=new Set(settingCatalog(c.universeKind).map(catalogKey));const all=await conn.query('SELECT identity_key FROM campaign_catalog WHERE campaign_id=?',[c.id]);const keys=new Set<string>(all.map((r:any)=>r.identity_key));let added=0,skipped=0;
   for(const e of b.entries){const key=catalogKey(e);if(keys.has(key)||bundledKeys.has(key)){skipped++;continue;}if(keys.size>=5000)ctx.fail(400,'Campaign catalog limit reached');
    await conn.query('INSERT INTO campaign_catalog(id,campaign_id,kind,name,category,model,source,identity_key) VALUES(?,?,?,?,?,?,?,?)',[randomUUID(),c.id,e.kind,e.name,e.category,e.model,e.source,key]);keys.add(key);added++;}
   if(added)await log(conn,c,u,'Catalog imported: '+added+' entries');return {added,skipped};
  });
  await ctx.notify(c.id);res.status(201).json(result);
 }));
 app.delete(path+'/catalog/:entryId',route(async(req,res)=>{
  const {c,gm}=await guard(req);requireGm(gm);const r=await query('DELETE FROM campaign_catalog WHERE campaign_id=? AND id=?',[c.id,req.params.entryId]);if(!r.affectedRows)ctx.fail(404,'Catalog entry not found');await ctx.notify(c.id);res.json({ok:true});
 }));
}
