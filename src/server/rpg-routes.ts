import type {Express,Request,Response,NextFunction} from 'express';
import {randomUUID} from 'node:crypto';
import rateLimit from 'express-rate-limit';
import {z} from 'zod';
import {canManage,canPlay,canEditCharacter,type Campaign,type User,type Character,type CharacterDraft,type RollRecord,type NumericResult,type NarrativeResult,type RollSource,NARRATIVE_DICE,NARRATIVE_SYMBOLS} from '../shared/model.js';
import {characterSchema,characterUpdateSchema} from './character-rules.js';
import {rollDice,recordNumeric,DiceError} from './dice.js';
import {rollNarrative,recordNarrative,narrativeFormula} from './narrative-dice.js';
import {pool} from './db.js';
type Context={
 requireUser:(req:Request)=>Promise<User>;
 campaign:(u:User,id:string)=>Promise<Campaign>;
 notify:(id:string,privateToGm?:boolean,ownerId?:string|null)=>Promise<void>;
 fail:(status:number,message:string)=>never;
};
const query=(sql:string,params:unknown[]=[])=>pool.query(sql,params);
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
const json=<T>(v:unknown):T=>typeof v==='string'?JSON.parse(v):v as T;
function fromRow(r:any):Character{return {id:r.id,name:r.name,species:r.species,career:r.career,biography:r.biography,sheet:json(r.sheet),ownerId:r.owner_id,ownerName:r.owner_name,status:r.status,xpTotal:Number(r.xp_total),xpAvailable:Number(r.xp_available),revision:Number(r.revision),updatedAt:r.updated_at};}
export function registerRpgRoutes(app:Express,ctx:Context){
 const path='/api/campaigns/:id';
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req);const c=await ctx.campaign(u,req.params.id);return {u,c};};
 const one=async(c:Campaign,id:string)=>{const rows=await query('SELECT ch.*,u.name AS owner_name FROM characters ch LEFT JOIN users u ON ch.owner_id=u.id WHERE ch.campaign_id=? AND ch.id=?',[c.id,id]);if(!rows.length)ctx.fail(404,'Character not found');return fromRow(rows[0]);};
 async function checkOwner(c:Campaign,b:CharacterDraft,previousOwner?:string|null){
  if(b.ownerId===null||b.ownerId===previousOwner)return;
  const rows=await query('SELECT role FROM campaign_members WHERE campaign_id=? AND user_id=?',[c.id,b.ownerId]);
  if(!rows.length||!['player','gm','assistant_gm'].includes(rows[0].role))ctx.fail(400,'Owner must be a campaign participant');
 }
 app.get(path+'/characters',route(async(req,res)=>{
  const {u,c}=await guard(req);
  if(!canPlay(c.role)){res.json([]);return;}
  const rows=await query('SELECT ch.*,u.name AS owner_name FROM characters ch LEFT JOIN users u ON ch.owner_id=u.id WHERE ch.campaign_id=? AND (?=TRUE OR ch.owner_id=?) ORDER BY ch.status,ch.name',[c.id,canManage(c.role),u.id]);res.json(rows.map(fromRow));
 }));
 app.post(path+'/characters',route(async(req,res)=>{
  const {u,c}=await guard(req);if(!canPlay(c.role))ctx.fail(403,'Insufficient permissions');
  const b=characterSchema.parse(req.body);
  if(!canManage(c.role)&&(b.ownerId!==u.id||b.status!=='active'||b.xpTotal!==0||b.xpAvailable!==0))ctx.fail(403,'Only GM may assign owner, status or XP');
  await checkOwner(c,b);const id=randomUUID();
  await query('INSERT INTO characters(id,campaign_id,owner_id,name,species,career,biography,sheet,status,xp_total,xp_available) VALUES (?,?,?,?,?,?,?,?,?,?,?)',[id,c.id,b.ownerId,b.name,b.species,b.career,b.biography,JSON.stringify(b.sheet),b.status,b.xpTotal,b.xpAvailable]);
  const ch=await one(c,id);await ctx.notify(c.id,true,ch.ownerId);res.status(201).json(ch);
 }));
 app.patch(path+'/characters/:characterId',route(async(req,res)=>{
  const {u,c}=await guard(req),previous=await one(c,req.params.characterId);
  if(!canEditCharacter(c.role,u.id,previous.ownerId,previous.status))ctx.fail(403,'Insufficient permissions');
  const {character:b,revision}=characterUpdateSchema.parse(req.body);
  if(!canManage(c.role)&&(b.ownerId!==previous.ownerId||b.status!==previous.status||b.xpTotal!==previous.xpTotal||b.xpAvailable!==previous.xpAvailable))ctx.fail(403,'Only GM may assign owner, status or XP');
  await checkOwner(c,b,previous.ownerId);
  const result=await query('UPDATE characters SET owner_id=?,name=?,species=?,career=?,biography=?,sheet=?,status=?,xp_total=?,xp_available=?,revision=revision+1 WHERE id=? AND campaign_id=? AND revision=?',[b.ownerId,b.name,b.species,b.career,b.biography,JSON.stringify(b.sheet),b.status,b.xpTotal,b.xpAvailable,previous.id,c.id,revision]);
  if(result.affectedRows!==1)ctx.fail(409,'Character changed; reopen before saving');
  const ch=await one(c,previous.id);await ctx.notify(c.id,true,ch.ownerId);if(previous.ownerId!==ch.ownerId&&previous.ownerId)await ctx.notify(c.id,true,previous.ownerId);res.json(ch);
 }));
 const commonRoll=z.object({note:z.string().trim().max(200).default(''),visibility:z.enum(['public','gm']).default('public'),characterId:z.string().uuid().nullable().default(null)});
 const numericFormula=z.string().trim().min(1).max(120);
 const narrativePool=z.object(Object.fromEntries(NARRATIVE_DICE.map(d=>[d,z.number().int().min(0).max(50).optional()]))).strict();
 const manualCounts=z.object(Object.fromEntries(NARRATIVE_SYMBOLS.map(d=>[d,z.number().int().min(0).max(100).optional()]))).strict();
 const rollSchema=z.union([
  commonRoll.extend({kind:z.literal('narrative'),source:z.literal('manual'),counts:manualCounts,forceOnly:z.boolean().default(false)}).strict(),
  commonRoll.extend({kind:z.literal('numeric'),source:z.literal('manual'),formula:numericFormula,values:z.array(z.number().int().min(1).max(100)).min(1).max(50)}).strict(),
  commonRoll.extend({kind:z.literal('narrative'),source:z.literal('digital').optional(),pool:narrativePool}).strict(),
  commonRoll.extend({kind:z.literal('numeric').optional(),source:z.literal('digital').optional(),formula:numericFormula}).strict()
 ]);
 function rollRow(r:any):RollRecord{
  const result=json<(NumericResult|NarrativeResult)&{source?:RollSource}>(r.result);
  const base={source:result.source==='manual'?'manual' as const:'digital' as const,id:String(r.id),actor:r.actor,characterName:r.character_name,formula:r.formula,note:r.note,visibility:r.visibility,createdAt:r.created_at};
  return result.kind==='narrative'?{...result,...base}:{...base,kind:'numeric',groups:result.groups,modifier:result.modifier,total:Number(r.total)};
 }
 app.get(path+'/rolls',route(async(req,res)=>{
  const {u,c}=await guard(req);const before=z.string().regex(/^[1-9]\d{0,19}$/).optional().parse(req.query.before);
  const rows=await query('SELECT CAST(r.id AS CHAR) AS id,r.character_name,r.formula,r.note,r.visibility,r.created_at,r.result,r.total,u.name AS actor FROM dice_rolls r JOIN users u ON r.actor_id=u.id WHERE r.campaign_id=? AND (r.visibility=\'public\' OR r.actor_id=? OR ?=TRUE) AND (? IS NULL OR r.id < CAST(? AS UNSIGNED)) ORDER BY r.id DESC LIMIT 51',[c.id,u.id,canManage(c.role),before??null,before??null]);
  const items=rows.slice(0,50).map(rollRow);res.json({items,nextBefore:rows.length>50?items[items.length-1].id:null});
 }));
 const limiter=rateLimit({windowMs:60000,limit:120,standardHeaders:true,legacyHeaders:false,handler:(_req,res)=>{res.status(429).json({error:'Too many rolls; retry shortly'});}});
 app.post(path+'/rolls',limiter,route(async(req,res)=>{
  const {u,c}=await guard(req);if(!canPlay(c.role))ctx.fail(403,'Insufficient permissions');
  const b=rollSchema.parse(req.body);let ch:Character|null=null;
  if(b.characterId){ch=await one(c,b.characterId);if(!canEditCharacter(c.role,u.id,ch.ownerId,ch.status)||ch.status!=='active')ctx.fail(403,'Character unavailable');}
  let result:NumericResult|NarrativeResult;try{result=b.kind==='narrative'?(b.source==='manual'?recordNarrative(b.counts,b.forceOnly):rollNarrative(b.pool)):{kind:'numeric',...(b.source==='manual'?recordNumeric(b.formula,b.values):rollDice(b.formula))};}catch(e){if(e instanceof DiceError)ctx.fail(400,e.message);throw e;}
  const source:RollSource=b.source==='manual'?'manual':'digital';
  const formula=result.kind==='narrative'?(source==='manual'?'Manual symbols':narrativeFormula(result.pool)):b.kind==='narrative'?'':b.formula;
  const total=result.kind==='narrative'?result.netSuccess:result.total;
  const insert=await query('INSERT INTO dice_rolls(campaign_id,actor_id,character_id,character_name,formula,result,total,note,visibility) VALUES (?,?,?,?,?,?,?,?,?)',[c.id,u.id,ch?.id??null,ch?.name??null,formula,JSON.stringify({...result,source}),total,b.note,b.visibility]);
  await ctx.notify(c.id,b.visibility==='gm',u.id);
  res.status(201).json({id:String(insert.insertId),actor:u.name,characterName:ch?.name??null,formula,note:b.note,visibility:b.visibility,createdAt:new Date().toISOString(),...result,source});
 }));
}
