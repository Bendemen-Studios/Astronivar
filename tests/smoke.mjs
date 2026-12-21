// Run only against an isolated test instance: creates persistent test records.
import assert from 'node:assert/strict';
const origin=process.env.TEST_ORIGIN||'http://localhost:3000';
const email=process.env.ADMIN_EMAIL, password=process.env.ADMIN_PASSWORD;
if(!email||!password)throw Error('Provide ADMIN_EMAIL and ADMIN_PASSWORD for test instance');
async function req(path,method='GET',body,cookie){
 const r=await fetch(origin+'/api'+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
assert.equal((await req('/health')).status,200);
assert.equal((await req('/campaigns')).status,401);
const a=await req('/auth/login','POST',{email,password});assert.equal(a.status,200);
const addr='smoke-'+Date.now()+'@example.com',pw='test-only-password-456';
assert.equal((await req('/users','POST',{name:'Test player',email:addr,password:pw},a.cookie)).status,201);
const player=await req('/auth/login','POST',{email:addr,password:pw});assert.equal(player.status,200);
const body={name:'Test '+Date.now(),description:'',era:'Test era',galaxyDate:'1',location:'Test world',chapter:'Test',treasury:5000};
const c=await req('/campaigns','POST',body,a.cookie);assert.equal(c.status,201);const path='/campaigns/'+c.data.id;
assert.equal((await req(path,'GET',undefined,player.cookie)).status,404);
assert.equal((await req(path+'/members','PUT',{email:addr,role:'player'},a.cookie)).status,200);
assert.equal((await req(path,'PATCH',body,player.cookie)).status,403);
assert.equal((await req(path+'/events','POST',{message:'A secret test note',privateToGm:true},a.cookie)).status,201);
assert.equal((await req(path,'GET',undefined,player.cookie)).data.events.some(e=>e.message==='A secret test note'),false);
assert.equal((await req(path,'GET',undefined,a.cookie)).data.events.some(e=>e.message==='A secret test note'),true);
assert.equal((await req('/auth/logout','POST',undefined,player.cookie)).status,200);
assert.equal((await req('/auth/me','GET',undefined,player.cookie)).status,401);
console.log('Integration smoke passed');
