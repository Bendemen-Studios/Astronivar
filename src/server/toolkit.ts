import type {PoolConnection} from 'mariadb';
import type {Express,Request,Response,NextFunction} from 'express';
import {pool} from './db.js';
import {transaction} from './asset-routes.js';
import {planState} from './plan-db.js';
import {AssetError} from './asset-rules.js';
import {canManage,type Campaign,type User} from '../shared/model.js';
import {projectToolkit,toolkitUpdate} from './toolkit-rules.js';
type Ctx={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string,privateToGm?:boolean)=>Promise<void>};
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
export async function readHouseRules(id:string,db:PoolConnection|typeof pool=pool){
 const [row]=await db.query('SELECT revision,public_rules FROM campaign_toolkits WHERE campaign_id=?',[id]);return projectToolkit(row,false).rules;
}
export function registerToolkit(app:Express,ctx:Ctx){
 const path='/api/campaigns/:id/toolkit';
 app.get(path,route(async(req,res)=>{
  const u=await ctx.requireUser(req),c=await ctx.campaign(u,req.params.id),gm=canManage(c.role);
  const [row]=await pool.query('SELECT revision,public_rules'+(gm?',gm_prep':'')+' FROM campaign_toolkits WHERE campaign_id=?',[c.id]);
  res.json(projectToolkit(row,gm));
 }));
 app.put(path,route(async(req,res)=>{
  const u=await ctx.requireUser(req),c=await ctx.campaign(u,req.params.id);
  if(!canManage(c.role))throw new AssetError(403,'Insufficient permissions');
  const b=toolkitUpdate.parse(req.body);
  await transaction(c.id,async db=>{
   const p=await planState(db,c.id),[owner]=await db.query('SELECT created_by FROM campaigns WHERE id=?',[c.id]);
   const gms=p.members.filter(m=>['gm','assistant_gm'].includes(m.role)).sort((a,b)=>a.user_id===owner.created_by?-1:b.user_id===owner.created_by?1:a.user_id.localeCompare(b.user_id));
   if(!(u.isAdmin||gms[0]?.user_id===u.id)||p.members.some(m=>m.user_id===u.id&&m.player_mode))throw new AssetError(403,'Insufficient permissions');
   const [current]=await db.query('SELECT revision FROM campaign_toolkits WHERE campaign_id=?',[c.id]);
   if(Number(current?.revision??0)!==b.revision)throw new AssetError(409,'Toolkit changed; reload before saving');
   await db.query('INSERT INTO campaign_toolkits(campaign_id,public_rules,gm_prep) VALUES(?,?,?) ON DUPLICATE KEY UPDATE public_rules=VALUES(public_rules),gm_prep=VALUES(gm_prep),revision=revision+1',[c.id,JSON.stringify(b.rules),JSON.stringify(b.prep)]);
  });await ctx.notify(c.id);res.json({ok:true});
 }));
}
