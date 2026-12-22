import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {activeGrantTier,grantSchema,grantExpiry,grantView,grantAudit} from '../src/server/plan-grants.js';
import {campaignAccessTier,automaticAllowed,checkSeatChange} from '../src/server/plan-rules.js';
import {toStoredTier} from '../src/server/billing-tier-storage.js';
const grant={id:'gift',tier:'voyager',expires_ms:null,revoked_ms:null};
test('admin gifts validate paid tier, duration and bounded internal reason',()=>{
 assert.ok(grantSchema.safeParse({tier:'constellation',durationDays:null}).success);
 assert.ok(grantSchema.safeParse({tier:'adventure',durationDays:30}).success);
 for(const b of [{tier:'free',durationDays:null},{tier:'open',durationDays:null},{tier:'voyager',durationDays:0},{tier:'voyager',durationDays:3651},{tier:'voyager',durationDays:1,reason:'x'.repeat(501)},{tier:'voyager',durationDays:1,paid:true}])assert.ok(!grantSchema.safeParse(b).success);
 assert.equal(grantExpiry(null,100),null);assert.equal(grantExpiry(7,100),604800100);
});
test('grant works independently of Mollie, expires and revokes, preserves higher paid entitlement',()=>{
 assert.equal(campaignAccessTier(null,100,grant),'voyager');
 assert.equal(activeGrantTier({...grant,expires_ms:100},100),'free');
 assert.equal(activeGrantTier({...grant,expires_ms:'101'},100),'voyager');
 assert.equal(activeGrantTier({...grant,revoked_ms:99},100),'free');
 const paid={tier:toStoredTier('navigator'),paid_until:200,provider_mode:'live'};
 assert.equal(campaignAccessTier(paid,100,grant),'navigator');
 assert.equal(campaignAccessTier(paid,100,{...grant,tier:'constellation'}),'constellation');
 assert.equal(campaignAccessTier(paid,100,{...grant,revoked_ms:99}),'navigator');
 assert.equal(campaignAccessTier(paid,200,{...grant,revoked_ms:99}),'free');
 assert.deepEqual(grantView(grant,100),{id:'gift',tier:'voyager',expiresAt:null});
 assert.equal(grantView({...grant,expires_ms:100},100),undefined);
 assert.ok(grantAudit({...grant,granted_ms:1,granted_by:'admin',reason:'private'},100).active);
});
test('gift applies normal player caps and AI eligibility, then revocation removes the grant only',()=>{
 const gm={user_id:'gm',role:'gm'},rows=[gm,...Array.from({length:8},(_,i)=>({user_id:'p'+i,role:'player'}))];
 const gifted=campaignAccessTier(null,100,grant);
 assert.ok(automaticAllowed(gifted,'automatic',rows));
 assert.throws(()=>checkSeatChange(gifted,'manual',rows,[...rows,{user_id:'p9',role:'player'}]));
 const revoked=campaignAccessTier(null,100,{...grant,revoked_ms:100});
 assert.equal(automaticAllowed(revoked,'automatic',rows),false);
 assert.throws(()=>checkSeatChange(revoked,'manual',rows,[...rows,{user_id:'p9',role:'player'}]));
});
test('migration is additive and grant table is independent of payment records',()=>{
 const sql=readFileSync(new URL('../migrations/029_campaign_plan_grants.sql',import.meta.url),'utf8');
 assert.match(sql,/CREATE TABLE IF NOT EXISTS campaign_plan_grants/);
 assert.doesNotMatch(sql,/ALTER TABLE|DROP TABLE|campaign_billing|campaign_payments|GENERATED ALWAYS/i);
});
