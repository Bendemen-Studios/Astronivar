import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseDonationAmount,donationAmount,donationStatus} from '../src/shared/donations.js';
import {readFileSync} from 'node:fs';
test('donations accept only valid one-off EUR amounts between 1 and 250',()=>{
 for(const [input,cents] of [['1',100],['3,50',350],['250.00',25000],['0.99',null],['250.01',null],['1e2',null],['0',null],['-5',null],['5.999',null]] as const)assert.equal(parseDonationAmount(input),cents);
 assert.deepEqual(donationAmount(350),{currency:'EUR',value:'3.50'});
});
test('donation status is verified against the authoritative amount, mode, reference and oneoff payment',()=>{
 const row={id:'ref',amount_cents:500,provider_mode:'test',payment_id:'tr_test'};
 const payment={id:'tr_test',mode:'test',metadata:{astronivarDonation:'ref'},amount:{currency:'EUR',value:'5.00'},sequenceType:'oneoff',status:'paid'};
 assert.equal(donationStatus(payment,row),'paid');assert.equal(donationStatus({...payment,status:'open'},row),'open');
 for(const p of [{...payment,amount:{currency:'EUR',value:'0.01'}},{...payment,mode:'live'},{...payment,metadata:{astronivarDonation:'other'}},{...payment,sequenceType:'recurring'},{...payment,subscriptionId:'sub_X'},{...payment,id:'tr_other'}])assert.equal(donationStatus(p,row),null);
 assert.equal(donationStatus({...payment,amountRefunded:{value:'5.00'}},row),'refunded');
 assert.equal(donationStatus({...payment,amountRefunded:{value:'2.00'}},row),'partially_refunded');
 assert.equal(donationStatus({...payment,amountChargedBack:{value:'5.00'}},row),'charged_back');
});
test('historical subscription shutdown is preserved while fresh checkout requires new consent',()=>{
 const sql=readFileSync('migrations/023_free_play_donations.sql','utf8'),routes=readFileSync('src/server/campaign-plans.ts','utf8');
 assert.match(sql,/CREATE TABLE IF NOT EXISTS subscription_shutdown/);assert.match(sql,/INSERT IGNORE INTO subscription_shutdown/);assert.doesNotMatch(sql,/DELETE FROM campaign_/i);
 assert.match(routes,/MOLLIE_ENABLE_CAMPAIGN_SUBSCRIPTIONS/);assert.match(routes,/mayCreateRenewal\(row,p.id,!!withdrawal\)/);assert.match(routes,/Previous subscription cancellation is still pending/);assert.match(readFileSync('migrations/027_campaign_subscription_restore.sql','utf8'),/renewal_allowed BOOLEAN NOT NULL DEFAULT FALSE/);
});

import {stopLegacyRenewal} from '../src/server/subscription-cancel-rules.js';
test('legacy renewal cancellation only succeeds after Mollie confirms the matching subscription',async()=>{
 const row={customer_id:'cst_x',subscription_id:'sub_x',provider_mode:'test'},calls:string[]=[];
 await stopLegacyRenewal(row,'test',async(path,method='GET')=>{calls.push(method+' '+path);return {id:'sub_x',mode:'test',status:method==='DELETE'?'canceled':'active'};});
 assert.deepEqual(calls,['GET /customers/cst_x/subscriptions/sub_x','DELETE /customers/cst_x/subscriptions/sub_x']);
 await stopLegacyRenewal(row,'test',async(_path,method='GET')=>{assert.equal(method,'GET');return {id:'sub_x',mode:'test',status:'canceled'};});
 await assert.rejects(stopLegacyRenewal(row,'live',async()=>{throw Error('must not contact provider');}),/mode mismatch/);
 await assert.rejects(stopLegacyRenewal(row,'test',async()=>({id:'sub_x',mode:'test',status:'active'})),/not confirmed/);
 await assert.rejects(stopLegacyRenewal(row,'test',async()=>({id:'sub_wrong',mode:'test',status:'canceled'})),/identity mismatch/);
});
