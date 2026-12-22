import type {Express,Request,Response,NextFunction} from 'express';
import type {PoolConnection} from 'mariadb';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {pool} from './db.js';
import {transaction} from './asset-routes.js';
import {AssetError,nextBalance} from './asset-rules.js';
import {planState} from './plan-db.js';
import {accessRules} from '../shared/plans.js';
import {canManage,canPlay,type Campaign,type User} from '../shared/model.js';
import {resources,facilities,type IndustryState,type IndustryView,type Resource} from '../shared/industry.js';
import {timelineMatch} from './multiplayer-rules.js';
import {newIndustry,build,runCycle,marketTrade,fulfillContract,validateSale,dailyContract,prices,industryAction,today,log,DAILY_TRADE_LIMIT,canIndustryManage} from './industry-rules.js';
type DB=PoolConnection|typeof pool;
type Ctx={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string)=>Promise<void>};
const need=(ok:unknown,message:string,status=409)=>{if(!ok)throw new AssetError(status,message);};
const uuid=z.string().uuid();
const parse=(r:any):IndustryState=>r?.payload?(typeof r.payload==='string'?JSON.parse(r.payload):r.payload):newIndustry();
const companySql='SELECT b.*,ch.owner_id AS owner_user,ch.status AS owner_status,l.name AS site,l.kind AS site_kind,l.hidden,l.archived,i.payload FROM businesses b LEFT JOIN characters ch ON ch.id=b.owner_character_id LEFT JOIN galaxy_locations l ON l.id=b.location_id LEFT JOIN industry_operations i ON i.business_id=b.id';
async function company(db:DB,cid:string,id:string){const [r]=await db.query(companySql+' WHERE b.id=? AND b.campaign_id=?',[id,cid]);need(r,'Business not found',404);return r;}
async function rights(db:DB,cid:string,u:User){
 const p=await planState(db,cid),[c]=await db.query('SELECT created_by FROM campaigns WHERE id=?',[cid]);
 const member=p.members.find(m=>m.user_id===u.id),gms=p.members.filter(m=>['gm','assistant_gm'].includes(m.role)).sort((a,b)=>a.user_id===c.created_by?-1:b.user_id===c.created_by?1:a.user_id.localeCompare(b.user_id)),players=p.members.filter(m=>m.role==='player'||m.player_mode).sort((a,b)=>a.user_id.localeCompare(b.user_id));
 return {p,gm:(u.isAdmin||gms[0]?.user_id===u.id)&&!member?.player_mode,player:players.slice(0,accessRules(p.tier).players).some(m=>m.user_id===u.id)&&!(p.mode==='manual'&&!p.gms)};
}
const owns=(r:any,u:User)=>r.owner_user===u.id&&r.owner_status==='active';
const visible=(r:any,u:User,a:Awaited<ReturnType<typeof rights>>)=>a.gm||(a.player&&owns(r,u));
const manage=(r:any,u:User,a:Awaited<ReturnType<typeof rights>>)=>canIndustryManage(a.gm,a.player,a.p.automatic,owns(r,u),a.p.mode==='automatic'&&!a.p.automatic);
function usable(r:any,s:IndustryState){need(r.status==='active'&&r.location_id&&!r.hidden&&!r.archived&&r.site,'Assign the active business to a visible, non-archived location first');need(!s.siteId||s.siteId===r.location_id,'Industrial assets are at the previous site; relocate first');s.siteId=r.location_id;}
async function save(db:DB,r:any,s:IndustryState){s.revision++;await db.query('INSERT INTO industry_operations(business_id,campaign_id,payload) VALUES(?,?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)',[r.id,r.campaign_id,JSON.stringify(s)]);}
async function ledger(db:DB,r:any,actor:string,balance:number,amount:number,kind:'income'|'expense',note:string){
 await db.query('UPDATE businesses SET balance=?,revision=revision+1 WHERE id=? AND campaign_id=?',[balance,r.id,r.campaign_id]);
 await db.query('INSERT INTO business_transactions(campaign_id,business_id,request_id,actor_id,kind,amount,balance,note) VALUES(?,?,?,?,?,?,?,?)',[r.campaign_id,r.id,randomUUID(),actor,kind,amount,balance,note]);
 r.balance=balance;
}
async function competition(db:DB,r:any){const [v]=await db.query("SELECT COUNT(*) AS n FROM businesses WHERE campaign_id=? AND location_id=? AND status='active'",[r.campaign_id,r.location_id]);return Number(v.n)||1;}
async function timelines(db:DB,aid:string,bid:string){
 const rows=await db.query('SELECT c.id,c.era,c.galaxy_date AS date,c.location,c.universe_kind,p.continuity,p.alias,p.enabled FROM campaigns c JOIN multiplayer_profiles p ON p.campaign_id=c.id WHERE c.id IN (?,?)',[aid,bid]);
 const a=rows.find((x:any)=>x.id===aid),b=rows.find((x:any)=>x.id===bid);
 return a?.enabled&&b?.enabled&&a.universe_kind===b.universe_kind&&timelineMatch(a,b)?{a,b}:null;
}
async function alliance(db:DB,cid:string,id:string,other?:string){
 const [a]=await db.query("SELECT * FROM multiplayer_links WHERE id=? AND kind='alliance' AND status='accepted' AND (campaign_a=? OR campaign_b=?)",[id,cid,cid]);need(a,'Accepted alliance required',403);
 const partner=a.campaign_a===cid?a.campaign_b:a.campaign_a;need(partner!==cid&&(!other||other===partner),'Invalid trade partner',403);
 const t=await timelines(db,cid,partner);need(t,'Both campaigns must enable multiplayer and share the same timeline');return {partner,alias:t!.b.alias};
}
async function both<T>(a:string,b:string,fn:(db:PoolConnection)=>Promise<T>){
 need(a!==b,'Cross-campaign trade requires distinct campaigns');const db=await pool.getConnection();try{await db.beginTransaction();for(const id of [a,b].sort()){const [r]=await db.query('SELECT id FROM campaigns WHERE id=? FOR UPDATE',[id]);need(r,'Campaign unavailable',404);}const result=await fn(db);await db.commit();return result;}catch(e){await db.rollback();throw e;}finally{db.release();}
}
export function registerIndustry(app:Express,ctx:Ctx){
 const path='/api/campaigns/:id/industry',route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req),c=await ctx.campaign(u,req.params.id);need(canPlay(c.role),'Insufficient permissions',403);return {u,c};};
 app.get(path,route(async(req,res)=>{
  const {u,c}=await guard(req),a=await rights(pool,c.id,u),day=today(),rows=await pool.query(companySql+' WHERE b.campaign_id=? ORDER BY b.name',[c.id]),businesses:IndustryView['businesses']=[];
  for(const r of rows.filter((x:any)=>visible(x,u,a))){
   const state=parse(r),rivals=await competition(pool,r);businesses.push({id:r.id,name:r.name,site:r.hidden||r.archived?null:r.site,siteKind:r.hidden||r.archived?null:r.site_kind,siteId:r.hidden||r.archived?null:r.location_id,balance:Number(r.balance),state:r.hidden&&!a.gm?{...state,siteId:null}:state,canManage:manage(r,u,a)&&!(a.p.mode==='automatic'&&!a.p.automatic),contract:dailyContract(r.id,day),competition:rivals,buyPrices:Object.fromEntries(resources.map(k=>[k,prices(k,rivals,state.influence).buy])) as any,sellPrices:Object.fromEntries(resources.map(k=>[k,prices(k,rivals,state.influence).sell])) as any});
  }
  const alliances:IndustryView['alliances']=[],links=await pool.query("SELECT id,campaign_a,campaign_b FROM multiplayer_links WHERE kind='alliance' AND status='accepted' AND (campaign_a=? OR campaign_b=?)",[c.id,c.id]);
  for(const l of links){const partner=l.campaign_a===c.id?l.campaign_b:l.campaign_a,t=await timelines(pool,c.id,partner);if(t)alliances.push({id:l.id,alias:t.b.alias});}
  const offers:IndustryView['offers']=[],allowed=new Map(alliances.map(x=>[x.id,x.alias])),owned=new Set(businesses.map(x=>x.id));
  const offersRows=await pool.query("SELECT o.*,b.name AS business,l.name AS site,l.hidden,l.archived,b.status AS business_status FROM industry_offers o JOIN businesses b ON b.id=o.seller_business_id LEFT JOIN galaxy_locations l ON l.id=b.location_id WHERE (o.seller_campaign_id=? OR o.buyer_campaign_id=?) ORDER BY o.created_ms DESC LIMIT 100",[c.id,c.id]);
  for(const r of offersRows){const out=r.seller_campaign_id===c.id;if(out?!owned.has(r.seller_business_id):(!allowed.has(r.alliance_id)||r.hidden||r.archived||r.business_status!=='active'||r.status!=='open'))continue;offers.push({id:r.id,direction:out?'outgoing':'incoming',partner:allowed.get(r.alliance_id)??'Unavailable alliance',business:r.business,site:r.hidden||r.archived?'Unavailable':r.site??'Unknown',resource:r.resource,quantity:Number(r.quantity),price:Number(r.price),status:r.status,sellerBusinessId:out?r.seller_business_id:'',allianceId:r.alliance_id});}
  res.json({day,businesses,alliances,offers,automaticPaused:a.p.mode==='automatic'&&!a.p.automatic} satisfies IndustryView);
 }));
 app.post(path+'/:businessId',route(async(req,res)=>{
  const {u,c}=await guard(req),id=uuid.parse(req.params.businessId),b=industryAction.parse(req.body),day=today();
  async function actor(db:DB){const a=await rights(db,c.id,u),r=await company(db,c.id,id);need(manage(r,u,a),'Only the GM or an eligible automatic-mode owner may manage this industry',403);need(!(a.p.mode==='automatic'&&!a.p.automatic),'Automatic campaign subscription is paused',403);const s=parse(r);need(s.revision===b.revision,'Industry changed; reload');return {r,s};}
  if(b.action==='purchase'){
   const [hint]=await pool.query("SELECT seller_campaign_id FROM industry_offers WHERE id=? AND buyer_campaign_id=?",[b.offerId,c.id]);need(hint,'Offer not found',404);
   await both(c.id,hint.seller_campaign_id,async db=>{
    const {r,s}=await actor(db),[offer]=await db.query("SELECT * FROM industry_offers WHERE id=? AND buyer_campaign_id=? FOR UPDATE",[b.offerId,c.id]);need(offer?.status==='open','Offer is no longer available');await alliance(db,c.id,offer.alliance_id,offer.seller_campaign_id);
    const seller=await company(db,offer.seller_campaign_id,offer.seller_business_id),ss=parse(seller);
    const [sellerUser]=await db.query('SELECT id,email,name,is_admin FROM users WHERE id=?',[offer.seller_user_id]);need(sellerUser,'Seller authority is no longer valid',403);
    const sellerActor:User={id:sellerUser.id,email:sellerUser.email,name:sellerUser.name,isAdmin:!!sellerUser.is_admin};
    need(manage(seller,sellerActor,await rights(db,offer.seller_campaign_id,sellerActor)),'Seller authority is no longer valid',403);
    usable(r,s);usable(seller,ss);
    const qty=Number(offer.quantity),price=Number(offer.price),resource=offer.resource as Resource,balances=validateSale(ss,s,resource,qty,price,Number(seller.balance),Number(r.balance));
    await ledger(db,seller,offer.seller_user_id,balances.seller,price,'income','Alliance export: '+qty+' '+resource);
    await ledger(db,r,u.id,balances.buyer,price,'expense','Alliance import: '+qty+' '+resource);
    log(ss,'Delivered '+qty+' '+resource+' via alliance trade');log(s,'Received '+qty+' '+resource+' via alliance trade');
    await save(db,seller,ss);await save(db,r,s);await db.query("UPDATE industry_offers SET status='filled',buyer_business_id=? WHERE id=?",[r.id,offer.id]);
   });await ctx.notify(hint.seller_campaign_id);
  }else await transaction(c.id,async db=>{
   const {r,s}=await actor(db);
   if(b.action==='cancel'){
    const result=await db.query("UPDATE industry_offers SET status='cancelled' WHERE id=? AND seller_business_id=? AND seller_campaign_id=? AND status='open'",[b.offerId,r.id,c.id]);need(result.affectedRows===1,'Offer is not open');log(s,'Cancelled alliance offer');
   }else if(b.action==='relocate'){
    need(r.status==='active'&&r.location_id&&!r.hidden&&!r.archived&&r.site,'Choose a visible industrial location');need(s.siteId&&s.siteId!==r.location_id,'No relocation required');
    need(s.facilities.every(k=>(facilities[k].sites as readonly string[]).includes(r.site_kind)),'Existing facilities cannot operate at the new location');
    const cost=500*Math.max(1,s.facilities.length);await ledger(db,r,u.id,nextBalance(Number(r.balance),-cost),cost,'expense','Industrial relocation');s.siteId=r.location_id;log(s,'Relocated industrial site');
   }else{
    usable(r,s);
    if(b.action==='build'){const cost=facilities[b.kind].cost;await ledger(db,r,u.id,build(s,b.kind,r.site_kind,r.location_id,Number(r.balance)),cost,'expense','Industry construction: '+facilities[b.kind].name);}
    if(b.action==='cycle')runCycle(s,day);
    if(b.action==='automation'){s.automation=b.enabled;s.autoSell=b.autoSell;log(s,b.enabled?'Daily automation enabled':'Daily automation disabled');}
    if(b.action==='market'){const result=marketTrade(s,day,b.resource,b.quantity,b.side,Number(r.balance),await competition(db,r));await ledger(db,r,u.id,result.balance,result.total,b.side==='buy'?'expense':'income','NPC market: '+b.quantity+' '+b.resource);}
    if(b.action==='contract'){const result=fulfillContract(s,r.id,day,Number(r.balance));await ledger(db,r,u.id,result.balance,result.total,'income','Local supply contract');}
    if(b.action==='offer'){
     const a=await alliance(db,c.id,b.allianceId);need(s.stock[b.resource]>=b.quantity,'Not enough stock');
     const [n]=await db.query("SELECT COUNT(*) AS n FROM industry_offers WHERE seller_business_id=? AND status='open'",[r.id]);need(Number(n.n)<20,'Maximum 20 open offers per business');
     await db.query('INSERT INTO industry_offers(id,seller_campaign_id,buyer_campaign_id,seller_business_id,seller_user_id,alliance_id,resource,quantity,price,created_ms) VALUES(?,?,?,?,?,?,?,?,?,?)',[randomUUID(),c.id,a.partner,r.id,u.id,b.allianceId,b.resource,b.quantity,b.price,Date.now()]);log(s,'Listed '+b.quantity+' '+b.resource+' for alliance trade');
    }
   }
   await save(db,r,s);
  });
  await ctx.notify(c.id);res.json({ok:true});
 }));
}
export function startIndustry(notify:Ctx['notify']){
 let busy=false;
 const tick=async()=>{if(busy)return;busy=true;try{
  const day=today(),rows=await pool.query("SELECT i.business_id,i.campaign_id FROM industry_operations i JOIN businesses b ON b.id=i.business_id JOIN galaxy_locations l ON l.id=b.location_id WHERE b.status='active' AND l.hidden=FALSE AND l.archived=FALSE AND JSON_UNQUOTE(JSON_EXTRACT(i.payload,'$.automation'))='true' AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(i.payload,'$.lastCycle')),'')<>? ORDER BY i.business_id",[day]);
  for(const entry of rows)try{
   const changed=await transaction(entry.campaign_id,async db=>{
    const r=await company(db,entry.campaign_id,entry.business_id),s=parse(r),p=await planState(db,r.campaign_id);if(!s.automation||s.lastCycle===day||!s.facilities.length||p.mode==='automatic'&&!p.automatic||p.mode==='manual'&&!p.gms)return false;
    usable(r,s);runCycle(s,day);
    if(s.autoSell){const qty=Math.min(s.stock[s.autoSell],DAILY_TRADE_LIMIT-s.traded);if(qty>0){
     const [c]=await db.query('SELECT created_by FROM campaigns WHERE id=?',[r.campaign_id]);const result=marketTrade(s,day,s.autoSell,qty,'sell',Number(r.balance),await competition(db,r));await ledger(db,r,c.created_by,result.balance,result.total,'income','Background industrial export');}}
    await save(db,r,s);return true;
   });if(changed)await notify(entry.campaign_id);
  }catch(e){if(!(e instanceof AssetError))console.error('Industry cycle error',e);}
 }catch(e){console.error('Industry scheduler error',e);}finally{busy=false;}};
 void tick();setInterval(()=>void tick(),60000).unref();
}
