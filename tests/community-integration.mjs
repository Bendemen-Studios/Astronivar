import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pool} from '../dist/server/server/db.js';
if(!process.env.DB_NAME?.startsWith('living_galaxy_test'))throw Error('Use a disposable integration database');
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:30311',key='2099-12';
async function req(path,method='GET',body,cookie){
 const r=await fetch(origin+'/api'+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
let created=false;
try{
 const now=Date.now(),state={title:'Integration event',premise:'Isolated test event.',source:'rules',history:[],finale:null,chapter:{day:1,closesAt:now+3600000,source:'rules',title:'Test scene',story:'A test relay awaits.',choices:[{text:'Repair relay',role:'Engineer',difficulty:12},{text:'Explore',role:'Pathfinder',difficulty:12},{text:'Negotiate',role:'Diplomat',difficulty:12}]}};
 const existing=await pool.query('SELECT event_key FROM community_events WHERE event_key=?',[key]);assert.equal(existing.length,0);
 await pool.query('INSERT INTO community_events(event_key,starts_ms,ends_ms,payload) VALUES(?,?,?,?)',[key,now-1000,now+3600000,JSON.stringify(state)]);created=true;
 const email='event-'+randomUUID()+'@example.com',password='test-only-password-456';
 assert.equal((await req('/auth/register','POST',{name:'Integration user',email,password})).status,201);
 const user=await req('/auth/login','POST',{email,password});assert.equal(user.status,200);
 assert.equal((await req('/campaigns','GET',undefined,user.cookie)).data.length,0);
 const base='/community-event',join={key,name:'Temporary pilot',role:'Engineer'},action={key,day:1,choice:0,note:'Repairing the relay.'};
 assert.equal((await req(base+'/action','POST',action,user.cookie)).status,403);
 assert.equal((await req(base+'/join','POST',join,user.cookie)).status,201);
 assert.equal((await req(base+'/join','POST',join,user.cookie)).status,409);
 assert.equal((await req(base+'/action','POST',{...action,day:2},user.cookie)).status,409);
 assert.equal((await req(base+'/action','POST',action,user.cookie)).status,201);
 assert.equal((await req(base+'/action','POST',action,user.cookie)).status,409);
 const view=await req(base+'?key='+key,'GET',undefined,user.cookie);assert.equal(view.status,200);assert.equal(view.data.event.participants,1);assert.equal(view.data.event.myAction.bonus,3);assert.equal(view.data.event.counts[0],1);assert.ok(!JSON.stringify(view.data).includes(email));
 assert.equal((await req('/campaigns','GET',undefined,user.cookie)).data.length,0);
 await pool.query('UPDATE community_events SET ends_ms=?,finished=TRUE WHERE event_key=?',[now-10,key]);
 assert.equal((await req(base+'/action','POST',action,user.cookie)).status,409);
 console.log('Community event integration checks passed');
}finally{if(created)await pool.query('DELETE FROM community_events WHERE event_key=?',[key]);await pool.end();}
