import type {Express,Request,Response,NextFunction} from 'express';
import {pool} from './db.js';
import {transaction} from './asset-routes.js';
import {readPolitics,savePolitics,politicsContext} from './politics-routes.js';
import {espionageAction,applyEspionage,espionageView} from './espionage-rules.js';
import {needPolitics} from './politics-rules.js';
import type {Campaign,User} from '../shared/model.js';
type Ctx={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string)=>Promise<void>};
export function registerEspionage(app:Express,ctx:Ctx){
 const path='/api/campaigns/:id/espionage',route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req);return {u,c:await ctx.campaign(u,req.params.id)};};
 app.get(path,route(async(req,res)=>{
  res.set('Cache-Control','private, no-store');const {u,c}=await guard(req),{revision,state}=await readPolitics(pool,c.id),{ctx:a}=await politicsContext(pool,c.id,u);
  res.json(espionageView(state,a,revision));
 }));
 app.post(path,route(async(req,res)=>{
  res.set('Cache-Control','private, no-store');const {u,c}=await guard(req),b=espionageAction.parse(req.body);
  await transaction(c.id,async db=>{const {revision,state}=await readPolitics(db,c.id,true),{ctx:a}=await politicsContext(db,c.id,u);needPolitics(revision===b.revision,'Politics changed; reload');await savePolitics(db,c.id,applyEspionage(state,b,a));});
  // Generic refresh contains no secret information; every client is filtered on GET.
  await ctx.notify(c.id);res.json({ok:true});
 }));
}
