import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {businessSchema,employeeSchema,businessTransactionSchema,businessBalance,periodSchema} from '../src/server/business-rules.js';
import {newBusiness,newEmployee} from '../src/shared/business.js';
import {MAX_CREDITS} from '../src/shared/model.js';
const id='33bc980a-3b69-4aeb-b4a9-8c57bb5d86cb';
test('business and staff validate fields, cross-model reference shape and status',()=>{
 assert.ok(businessSchema.safeParse({...newBusiness(),name:'Shipyard',category:'Industry',ownerCharacterId:id}).success);
 assert.ok(!businessSchema.safeParse({...newBusiness(),name:'X',category:'X',locationId:'bad'}).success);
 assert.ok(!businessSchema.safeParse({...newBusiness(),name:'X',category:'X',balance:100}).success);
 assert.ok(employeeSchema.safeParse({...newEmployee(),name:'NPC',duty:'Pilot',salary:100}).success);
 assert.ok(!employeeSchema.safeParse({...newEmployee(),name:'NPC',duty:'Pilot',salary:-5}).success);
});
test('business transactions and monthly salary enforce positive amounts and period',()=>{
 const b={requestId:id,note:'Test',amount:10};
 assert.ok(businessTransactionSchema.safeParse({...b,kind:'fund',store:'treasury'}).success);
 assert.ok(!businessTransactionSchema.safeParse({...b,kind:'fund'}).success);
 assert.ok(businessTransactionSchema.safeParse({...b,kind:'salary',staffId:id,period:'2026-12'}).success);
 assert.ok(!periodSchema.safeParse('2026-13').success);
 assert.ok(!businessTransactionSchema.safeParse({...b,kind:'expense',amount:0}).success);
});
test('company money cannot overdraw or overflow and closed companies only withdraw',()=>{
 assert.equal(businessBalance(100,'income',20,'active'),120);
 assert.equal(businessBalance(100,'salary',20,'active'),80);
 assert.equal(businessBalance(100,'withdraw',100,'closed'),0);
 assert.throws(()=>businessBalance(100,'expense',101,'active'));
 assert.throws(()=>businessBalance(MAX_CREDITS,'fund',1,'active'));
 assert.throws(()=>businessBalance(100,'income',1,'closed'));
});
