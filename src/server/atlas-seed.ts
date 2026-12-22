import {randomUUID} from 'node:crypto';
import type {PoolConnection} from 'mariadb';
import {pool} from './db.js';
import {defaultAtlas} from '../shared/atlas.js';
import {routeEndpoints} from './galaxy-rules.js';
// Caller holds the campaign lock (or is creating that campaign in this transaction).
// Existing names, hidden/archived records, routes and revision numbers remain untouched.
export async function seedAtlas(conn:PoolConnection,campaignId:string,start:string,withRoutes=true){
 const atlas=defaultAtlas(start);
 let created=0,routesCreated=0;
 for(const l of atlas.locations){
  const r=await conn.query('INSERT IGNORE INTO galaxy_locations(id,campaign_id,name,kind,region,x,y,description,hidden,archived) VALUES (?,?,?,?,?,?,?,?,?,?)',[randomUUID(),campaignId,l.name,l.kind,l.region,l.x,l.y,l.description,l.hidden,l.archived]);created+=Number(r.affectedRows);
 }
 if(withRoutes){
  const rows=await conn.query('SELECT id,name FROM galaxy_locations WHERE campaign_id=? AND hidden=FALSE AND archived=FALSE',[campaignId]),ids=new Map<string,string>(rows.map((r:any)=>[r.name.toLowerCase(),r.id]));
  for(const r of atlas.routes){const a=ids.get(r.a.toLowerCase()),b=ids.get(r.b.toLowerCase());if(!a||!b||a===b)continue;const [origin,dest]=routeEndpoints(a,b);
   const result=await conn.query('INSERT IGNORE INTO galaxy_routes(id,campaign_id,origin_id,destination_id,name,hours,fuel_cost,hidden,active) VALUES (?,?,?,?,?,?,?,FALSE,TRUE)',[randomUUID(),campaignId,origin,dest,(r.a+' – '+r.b).slice(0,120),r.hours,r.fuelCost]);routesCreated+=Number(result.affectedRows);
  }
 }
 return {created,routesCreated};
}
// Existing empty maps get the new defaults; populated maps are opt-in via Starter atlas.
export async function seedEmptyAtlases(){
 const rows=await pool.query('SELECT c.id FROM campaigns c WHERE NOT EXISTS (SELECT 1 FROM galaxy_locations l WHERE l.campaign_id=c.id)');
 for(const row of rows){
  const conn=await pool.getConnection();
  try{
   await conn.beginTransaction();
   const [c]=await conn.query('SELECT location FROM campaigns WHERE id=? FOR UPDATE',[row.id]);
   if(c){const [existing]=await conn.query('SELECT id FROM galaxy_locations WHERE campaign_id=? LIMIT 1',[row.id]);if(!existing)await seedAtlas(conn,row.id,c.location);}
   await conn.commit();
  }catch(e){await conn.rollback();throw e;}finally{conn.release();}
 }
}
