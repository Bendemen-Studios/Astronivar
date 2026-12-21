import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hashPassword,verifyPassword,newToken,tokenHash,getToken} from '../src/server/security.js';
import {canManage,canManageMembers,moduleRegistry} from '../src/shared/model.js';
test('password verification and unique salts',async()=>{
 const p='a-long-demo-password',a=await hashPassword(p),b=await hashPassword(p);
 assert.notEqual(a,b);assert.ok(await verifyPassword(p,a));assert.ok(!await verifyPassword('wrong',a));assert.ok(!await verifyPassword(p,'invalid'));
});
test('session tokens are random and only hashed server-side',()=>{
 const token=newToken();assert.match(token,/^[a-f0-9]{64}$/);assert.notEqual(token,newToken());assert.notEqual(token,tokenHash(token));assert.equal(getToken('other=x; lg_session='+token),token);assert.equal(getToken('lg_session=bad'),undefined);
});
test('role separation',()=>{
 for(const r of ['admin','gm'] as const){assert.ok(canManage(r));assert.ok(canManageMembers(r));}
 assert.ok(canManage('assistant_gm'));assert.ok(!canManageMembers('assistant_gm'));
 for(const r of ['player','spectator'] as const){assert.ok(!canManage(r));assert.ok(!canManageMembers(r));}
});
test('module identifiers are unique',()=>assert.equal(new Set(moduleRegistry.map(m=>m[0])).size,moduleRegistry.length));
