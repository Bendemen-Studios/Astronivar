import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarizeAdmin} from '../src/server/admin-overview.js';
import {adminTabs} from '../src/shared/admin.js';
const now=123456;
const row={id:'a',name:'Campaign A',owner_name:'Owner',mode:'automatic',members:'4',tier:'death_star',paid_until:now+1000,provider_mode:'live',grant_id:'gift',grant_tier:'voyager',grant_expires_ms:null,grant_revoked_ms:null,live:1,customer_id:'secret customer',reason:'private'};
test('admin summary uses the verified higher tier and exposes only safe fields',()=>{
 const data=summarizeAdmin([row],{users:4n,admins:1n},now);
 assert.equal(data.campaigns[0].tier,'constellation');assert.equal(data.campaigns[0].grant?.tier,'voyager');
 assert.equal(data.paidCampaigns,1);assert.equal(data.activeGifts,1);assert.equal(data.liveSessions,1);assert.equal(data.users,4);
 assert.equal(data.campaigns[0].members,4);assert.ok(!JSON.stringify(data).includes('secret customer'));assert.ok(!JSON.stringify(data).includes('private'));
});
test('expired or revoked gift and expired payment are not counted',()=>{
 const data=summarizeAdmin([{...row,paid_until:now,grant_expires_ms:now},{...row,id:'b',paid_until:0,grant_revoked_ms:now,live:0}],{users:2,admins:1},now);
 assert.deepEqual(data.campaigns.map(c=>c.tier),['free','free']);assert.equal(data.activeGifts,0);assert.equal(data.paidCampaigns,0);
});
test('gift-only campaign is not counted as paid and absent campaign mode defaults manual',()=>{
 const data=summarizeAdmin([{...row,mode:null,paid_until:0,live:0}],{users:1,admins:1},now);
 assert.equal(data.campaigns[0].tier,'voyager');assert.equal(data.campaigns[0].paidTier,'free');assert.equal(data.paidCampaigns,0);assert.equal(data.activeGifts,1);assert.equal(data.campaigns[0].mode,'manual');
 assert.equal(new Set(adminTabs).size,6);
});
