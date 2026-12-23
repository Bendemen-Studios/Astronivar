import {enforcePoliticalEmbargo} from './politics-routes.js';
import type {Express,Request,Response,NextFunction} from 'express';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {pool} from './db.js';
import {canManage,canPlay,MAX_CREDITS,MAX_ITEMS,type Campaign,type User,type InventoryItem} from '../shared/model.js';
import {marketPrices,quoteTrade,type MarketListing,type MarketTrade} from '../shared/economy.js';
import {AssetError,canUseStore,nextBalance,storeRef} from './asset-rules.js';
import {transaction,lockedStore,writeBalance,lockItem,logInventory} from './asset-routes.js';
type Context={requireUser:(req:Request)=>Promise<User>;campaign:(u:User,id:string)=>Promise<Campaign>;notify:(id:string,privateToGm?:boolean,ownerId?:string|null)=>Promise<void>;fail:(status:number,message:string)=>never};
const route=(fn:(req:Request,res:Response)=>Promise<void>)=>(req:Request,res:Response,next:NextFunction)=>void fn(req,res).catch(next);
const uuid=z.string().uuid(),int=(min:number,max:number)=>z.number().int().min(min).max(max);
const draft=z.object({locationId:uuid,factionId:uuid.nullable(),name:z.string().trim().min(1).max(100),category:z.string().trim().min(1).max(60),basePrice:int(1,MAX_CREDITS),stock:int(0,MAX_ITEMS),targetStock:int(1,MAX_ITEMS),modifier:int(25,400),blackMarket:z.boolean(),blocked:z.boolean(),visible:z.boolean(),eventNote:z.string().trim().max(300)}).strict();
const trade=z.object({requestId:uuid,listingId:uuid,revision:int(1,4294967295),store:storeRef,side:z.enum(['buy','sell']),quantity:int(1,MAX_ITEMS),unitPrice:int(1,MAX_CREDITS),itemId:uuid.nullable()}).strict().refine(b=>b.side==='sell'?b.itemId!==null:b.itemId===null);
const selection='SELECT m.*,l.name AS location_name,l.hidden AS location_hidden,l.archived AS location_archived,f.visible AS faction_visible,f.data AS faction_data FROM market_listings m JOIN galaxy_locations l ON l.id=m.location_id AND l.campaign_id=m.campaign_id LEFT JOIN story_entries f ON f.id=m.faction_id AND f.campaign_id=m.campaign_id AND f.kind=\'factions\'';
function publicMarket(r:any){return !!r.visible&&!r.location_hidden&&!r.location_archived&&(!r.faction_id||!!r.faction_visible);}
function listing(r:any):MarketListing{
 const f=r.faction_data?(typeof r.faction_data==='string'?JSON.parse(r.faction_data):r.faction_data):null;
 const reputation=Number(f?.reputation??0),stock=Number(r.stock),basePrice=Number(r.base_price),targetStock=Number(r.target_stock),modifier=Number(r.modifier),blackMarket=!!r.black_market;
 return {id:r.id,locationId:r.location_id,locationName:r.location_name,factionId:r.faction_id,factionName:f?.name??null,reputation,name:r.name,category:r.category,basePrice,stock,targetStock,modifier,blackMarket,blocked:!!r.blocked||!!r.location_archived,visible:!!r.visible,eventNote:r.event_note,revision:Number(r.revision),...marketPrices(basePrice,stock,targetStock,modifier,reputation,blackMarket)};
}
const tradeRow=(r:any):MarketTrade=>({id:String(r.id),storeRef:r.store_ref,storeName:r.store_name,itemName:r.item_name,locationName:r.location_name,side:r.side,quantity:Number(r.quantity),unitPrice:Number(r.unit_price),total:Number(r.total),createdAt:r.created_at});
export function registerEconomyRoutes(app:Express,ctx:Context){
 const path='/api/campaigns/:id/economy';
 const guard=async(req:Request)=>{const u=await ctx.requireUser(req);return {u,c:await ctx.campaign(u,req.params.id)};};
 app.get(path,route(async(req,res)=>{
  const {u,c}=await guard(req),gm=canManage(c.role),before=z.string().regex(/^[1-9]\d{0,19}$/).optional().parse(req.query.before);
  const rows=await pool.query(selection+' WHERE m.campaign_id=? ORDER BY l.name,m.name',[c.id]);
  const history=await pool.query('SELECT CAST(t.id AS CHAR) AS id,t.store_ref,t.store_name,t.item_name,t.location_name,t.side,t.quantity,t.unit_price,t.total,t.created_at FROM market_trades t WHERE t.campaign_id=? AND (?=TRUE OR (?=TRUE AND EXISTS(SELECT 1 FROM characters ch WHERE ch.campaign_id=t.campaign_id AND ch.id=t.store_ref AND ch.owner_id=?))) AND (? IS NULL OR t.id<CAST(? AS UNSIGNED)) ORDER BY t.id DESC LIMIT 51',[c.id,gm,c.role==='player',u.id,before??null,before??null]);
  res.json({listings:rows.filter((r:any)=>gm||publicMarket(r)).map(listing),trades:history.slice(0,50).map(tradeRow),nextBefore:history.length>50?String(history[49].id):null});
 }));
 async function save(req:Request,res:Response,edit:boolean){
  const {u,c}=await guard(req);if(!canManage(c.role))ctx.fail(403,'Insufficient permissions');
  const b=z.object({listing:draft,revision:edit?int(1,4294967295):z.literal(0)}).strict().parse(req.body),d=b.listing,id=edit?uuid.parse(req.params.listingId):randomUUID();
  await transaction(c.id,async conn=>{
   const loc=await conn.query('SELECT id FROM galaxy_locations WHERE id=? AND campaign_id=? AND archived=FALSE',[d.locationId,c.id]);if(!loc.length)throw new AssetError(400,'Location unavailable');
   if(d.factionId){const f=await conn.query("SELECT id FROM story_entries WHERE id=? AND campaign_id=? AND kind='factions'",[d.factionId,c.id]);if(!f.length)throw new AssetError(400,'Faction not found');}
   const duplicate=await conn.query('SELECT id FROM market_listings WHERE campaign_id=? AND location_id=? AND name=? AND category=? AND black_market=? AND id<>?',[c.id,d.locationId,d.name,d.category,d.blackMarket,id]);if(duplicate.length)throw new AssetError(409,'Listing already exists');
   const values=[d.locationId,d.factionId,d.name,d.category,d.basePrice,d.stock,d.targetStock,d.modifier,d.blackMarket,d.blocked,d.visible,d.eventNote];
   if(edit){const r=await conn.query('UPDATE market_listings SET location_id=?,faction_id=?,name=?,category=?,base_price=?,stock=?,target_stock=?,modifier=?,black_market=?,blocked=?,visible=?,event_note=?,revision=revision+1 WHERE campaign_id=? AND id=? AND revision=?',[...values,c.id,id,b.revision]);if(!r.affectedRows)throw new AssetError(409,'Listing changed; reopen before saving');}
   else await conn.query('INSERT INTO market_listings(location_id,faction_id,name,category,base_price,stock,target_stock,modifier,black_market,blocked,visible,event_note,campaign_id,id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[...values,c.id,id]);
   await conn.query('INSERT INTO campaign_events(id,campaign_id,actor_id,message,private_to_gm) VALUES (?,?,?,?,TRUE)',[randomUUID(),c.id,u.id,('Market: '+d.name+' '+(edit?'updated':'created')+' · stock '+d.stock+' · modifier '+d.modifier+'%'+(d.blocked?' · blocked':'')+(d.eventNote?' · '+d.eventNote:'')).slice(0,500)]);
  });
  await ctx.notify(c.id);res.status(edit?200:201).json({id});
 }
 app.post(path+'/listings',route((req,res)=>save(req,res,false)));
 app.patch(path+'/listings/:listingId',route((req,res)=>save(req,res,true)));
 app.post(path+'/trades',route(async(req,res)=>{
  const {u,c}=await guard(req);if(!canPlay(c.role))ctx.fail(403,'Insufficient permissions');
  const b=trade.parse(req.body);
  const result=await transaction(c.id,async(conn,treasury)=>{
   const previous=await conn.query('SELECT CAST(id AS CHAR) AS id,actor_id,listing_id,store_ref,side,quantity,item_id,unit_price,total FROM market_trades WHERE campaign_id=? AND request_id=?',[c.id,b.requestId]);
   if(previous.length){const p=previous[0];if(p.actor_id!==u.id||p.listing_id!==b.listingId||p.store_ref!==b.store||p.side!==b.side||Number(p.quantity)!==b.quantity||Number(p.unit_price)!==b.unitPrice||(b.side==='sell'&&p.item_id!==b.itemId))throw new AssetError(409,'Trade request conflict');return {id:String(p.id),total:Number(p.total),duplicate:true};}
   const rows=await conn.query(selection+' WHERE m.campaign_id=? AND m.id=? FOR UPDATE',[c.id,b.listingId]);if(!rows.length||(!canManage(c.role)&&!publicMarket(rows[0])))throw new AssetError(404,'Listing not found');
   const m=listing(rows[0]);if(m.blocked)throw new AssetError(400,'Market blocked');
   await enforcePoliticalEmbargo(conn,c.id,m.locationId,b.store);
   if(m.revision!==b.revision)throw new AssetError(409,'Listing changed; reopen before saving');
   const store=await lockedStore(conn,c,b.store,treasury);if(!canUseStore(c.role,u.id,store,b.store))throw new AssetError(403,'Insufficient permissions');
   if(!canManage(c.role)){
    const present=await conn.query("SELECT s.id FROM ships s LEFT JOIN ship_crew sc ON sc.ship_id=s.id AND sc.character_id=? WHERE s.campaign_id=? AND s.location_id=? AND s.status IN ('docked','active') AND (s.owner_character_id=? OR sc.character_id=?) LIMIT 1",[b.store,c.id,m.locationId,b.store,b.store]);
    if(!present.length)throw new AssetError(400,'Character has no active ship at this market');
   }
   const buy=b.side==='buy';let quote:ReturnType<typeof quoteTrade>;try{quote=quoteTrade(m,b.side,b.quantity);}catch(e){throw new AssetError(400,e instanceof Error?e.message:'Invalid quote');}
   const {unitPrice:unit,total,stock}=quote;if(unit!==b.unitPrice)throw new AssetError(409,'Price changed; refresh your quote');
   const balance=nextBalance(store.balance,buy?-total:total);
   const itemId=buy?randomUUID():b.itemId!;let item:InventoryItem;
   if(buy){
    item={id:itemId,storeRef:b.store,name:m.name,category:m.category,description:'',quantity:b.quantity,equipped:0,unitValue:unit,revision:1};
    await conn.query('INSERT INTO inventory_items(id,campaign_id,character_id,name,category,description,quantity,equipped,unit_value) VALUES (?,?,?,?,?,?,?,?,?)',[itemId,c.id,b.store==='treasury'?null:b.store,m.name,m.category,'',b.quantity,0,unit]);
    await logInventory(conn,c,u,item,'grant',null,b.store,b.quantity,{marketId:m.id,unitPrice:unit});
   }else{
    item=await lockItem(conn,c,itemId);
    if(item.storeRef!==b.store||item.name!==m.name||item.category!==m.category||item.quantity-item.equipped<b.quantity)throw new AssetError(400,'Insufficient matching unequipped stock');
    await conn.query('UPDATE inventory_items SET quantity=quantity-?,revision=revision+1 WHERE id=? AND campaign_id=?',[b.quantity,itemId,c.id]);
    await logInventory(conn,c,u,item,'consume',b.store,null,b.quantity,{marketId:m.id,unitPrice:unit});
   }
   await writeBalance(conn,c,b.store,balance);
   await conn.query('INSERT INTO credit_transactions(campaign_id,request_id,actor_id,kind,from_ref,to_ref,from_name,to_name,amount,from_balance,to_balance,note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',[c.id,b.requestId,u.id,buy?'expense':'deposit',buy?b.store:null,buy?null:b.store,buy?store.name:null,buy?null:store.name,total,buy?balance:null,buy?null:balance,'Market: '+m.name+' × '+b.quantity]);
   await conn.query('UPDATE market_listings SET stock=?,revision=revision+1 WHERE campaign_id=? AND id=?',[stock,c.id,m.id]);
   const inserted=await conn.query('INSERT INTO market_trades(campaign_id,request_id,actor_id,listing_id,store_ref,store_name,item_id,item_name,location_name,side,quantity,unit_price,total) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',[c.id,b.requestId,u.id,m.id,b.store,store.name,itemId,m.name,m.locationName,b.side,b.quantity,unit,total]);
   return {id:String(inserted.insertId),total,duplicate:false};
  });
  if(!result.duplicate)await ctx.notify(c.id);res.status(result.duplicate?200:201).json(result);
 }));
}
