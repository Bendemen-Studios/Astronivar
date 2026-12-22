import {toStoredTier,fromStoredTier} from '../src/server/billing-tier-storage.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TIERS,eur} from '../src/shared/plans.js';
import {effectiveTier,seats,fits,checkSeatChange,automaticAllowed,addMonthUTC} from '../src/server/plan-rules.js';
import {validPayment,checkoutUrl} from '../src/server/mollie.js';
const gm={user_id:'gm',role:'gm'},player=(n:number)=>({user_id:'p'+n,role:'player'});
test('all tier prices and player caps',()=>{assert.deepEqual(Object.values(TIERS).map(p=>[p.players,p.gm,p.cents,p.ai]),[[2,1,0,false],[4,1,350,false],[8,1,750,true],[12,1,1250,true],[18,1,2000,true]]);assert.equal(eur('constellation'),'20.00');});
test('limits count assistant GMs and GM player mode',()=>{const rows=[gm,player(1),player(2)];assert.equal(fits('free',rows,'manual'),true);assert.throws(()=>checkSeatChange('free','manual',rows,[...rows,player(3)]));assert.throws(()=>checkSeatChange('free','manual',rows,[...rows,{user_id:'g2',role:'assistant_gm'}]));assert.throws(()=>checkSeatChange('free','manual',rows,rows.slice(1)));assert.equal(seats([{...gm,player_mode:true},player(1)]).players,2);});
test('only paid upper tiers in automatic mode, no over-cap',()=>{for(const t of ['free','adventure'] as const)assert.equal(automaticAllowed(t,'automatic',[gm]),false);assert.equal(automaticAllowed('voyager','manual',[gm]),false);assert.equal(automaticAllowed('voyager','automatic',[gm]),true);assert.equal(automaticAllowed('voyager','automatic',[gm,...Array.from({length:9},(_,i)=>player(i))]),false);});
test('expired subscriptions never grant paid access',()=>{assert.equal(effectiveTier({tier:toStoredTier('voyager'),paid_until:100},100),'free');assert.equal(effectiveTier({tier:toStoredTier('voyager'),paid_until:101},100),'voyager');assert.equal(effectiveTier(null),'free');});
test('calendar month handling clamps month end',()=>{assert.equal(new Date(addMonthUTC(Date.parse('2026-01-31T12:00:00Z'))).toISOString(),'2026-02-28T12:00:00.000Z');});
test('verify paid amount, identity and provider mode rather than redirect',()=>{const row={tier:toStoredTier('voyager'),customer_id:'cst_x',first_payment_id:'tr_a',subscription_id:'sub_x',provider_mode:'live'};const p={id:'tr_a',amount:{currency:'EUR',value:'7.50'},customerId:'cst_x',sequenceType:'first',status:'paid',mode:'live'};assert.ok(validPayment(p,row));assert.ok(!validPayment({...p,status:'open'},row));assert.ok(!validPayment({...p,amount:{currency:'EUR',value:'0.01'}},row));assert.ok(!validPayment({...p,customerId:'cst_other'},row));assert.ok(!validPayment({...p,mode:'test'},row));assert.ok(!validPayment({...p,amountRefunded:{value:'7.50'}},row));assert.ok(validPayment({...p,id:'tr_b',sequenceType:'recurring',subscriptionId:'sub_x'},row));assert.ok(!validPayment({...p,id:'tr_b',sequenceType:'recurring',subscriptionId:'wrong'},row));assert.throws(()=>checkoutUrl('https://mollie.com.evil.example/checkout'));});

test('billing storage identifiers map without changing prices or rejecting existing subscriptions',()=>{for(const t of ['adventure','voyager','navigator','constellation'] as const)assert.equal(fromStoredTier(toStoredTier(t)),t);assert.equal(fromStoredTier('unknown'),null);assert.equal(fromStoredTier(null),null);});

import {campaignAccessTier,mayCreateRenewal} from '../src/server/plan-rules.js';
test('restored caps and verified paid periods apply; no renewal of legacy attempts',()=>{
 assert.equal(campaignAccessTier(),'free');
 assert.equal(campaignAccessTier({tier:toStoredTier('voyager'),paid_until:200},100),'voyager');
 assert.equal(campaignAccessTier({tier:toStoredTier('voyager'),paid_until:200},200),'free');
 const row={state:'pending',first_payment_id:'tr_a',subscription_id:null,renewal_allowed:1};
 assert.ok(mayCreateRenewal(row,'tr_a',false));
 for(const b of [{...row,renewal_allowed:0},{...row,state:'cancelled'},{...row,subscription_id:'sub_a'}])assert.equal(mayCreateRenewal(b,'tr_a',false),false);
 assert.equal(mayCreateRenewal(row,'tr_b',false),false);assert.equal(mayCreateRenewal(row,'tr_a',true),false);
});
