import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MAX_CREDITS} from '../src/shared/model.js';
import {bankSchema,itemSchema,inventoryMutation,nextBalance,canUseStore,canReceiveStore,reduceInventory,AssetError} from '../src/server/asset-rules.js';
const id='c6648439-27c9-4134-a656-88c84ae3279b',requestId='b7bdc6b5-5738-4c14-8f74-f2ddee594f72';
test('integer credit arithmetic rejects overdrafts and overflow',()=>{
 assert.equal(nextBalance(5000,-150),4850);
 assert.equal(nextBalance(0,150),150);
 assert.throws(()=>nextBalance(10,-11),AssetError);
 assert.throws(()=>nextBalance(MAX_CREDITS,1),AssetError);
 assert.throws(()=>nextBalance(10,0.5),AssetError);
});
test('bank schema validates amounts, account IDs, request IDs and notes',()=>{
 const b={kind:'transfer',from:'treasury',to:id,amount:50,note:'Starting credits',requestId};
 assert.ok(bankSchema.safeParse(b).success);
 for(const amount of [0,-5,1.5,MAX_CREDITS+1])assert.ok(!bankSchema.safeParse({...b,amount}).success);
 assert.ok(!bankSchema.safeParse({...b,to:'foreign'}).success);
 assert.ok(!bankSchema.safeParse({...b,note:'  '}).success);
 assert.ok(!bankSchema.safeParse({...b,requestId:'bad'}).success);
});
test('bank and inventory access separates GM, owner, other player, archived and spectator',()=>{
 const own={ownerId:'owner',status:'active'},shared={ownerId:null,status:'shared'},retired={ownerId:'owner',status:'retired'};
 assert.ok(canUseStore('player','owner',own,id));
 assert.ok(!canUseStore('player','other',own,id));
 assert.ok(!canUseStore('player','owner',shared,'treasury'));
 assert.ok(canReceiveStore('player','owner',shared,'treasury'));
 assert.ok(!canReceiveStore('player','other',own,id));
 assert.ok(!canUseStore('player','owner',retired,id));
 assert.ok(!canReceiveStore('player','owner',retired,id));
 assert.ok(!canUseStore('spectator','owner',own,id));
 assert.ok(!canReceiveStore('spectator','owner',shared,'treasury'));
 assert.ok(canUseStore('gm','gm',shared,'treasury'));
 assert.ok(canReceiveStore('assistant_gm','gm',retired,id));
});
test('partial transfer/consumption leaves valid quantity and equipped count',()=>{
 assert.deepEqual(reduceInventory(8,3,2),{quantity:6,equipped:3});
 assert.deepEqual(reduceInventory(8,5,6),{quantity:2,equipped:2});
 assert.deepEqual(reduceInventory(2,2,2),{quantity:0,equipped:0});
 for(const n of [0,-1,1.5,9])assert.throws(()=>reduceInventory(8,3,n),AssetError);
});
test('inventory schemas validate stock, equipped and revision',()=>{
 const i={name:'Item',category:'Materials',description:'',quantity:3,equipped:2,unitValue:10};
 assert.ok(itemSchema.safeParse(i).success);
 assert.ok(!itemSchema.safeParse({...i,equipped:4}).success);
 assert.ok(!itemSchema.safeParse({...i,quantity:-1}).success);
 assert.ok(!itemSchema.safeParse({...i,unitValue:1.5}).success);
 assert.ok(inventoryMutation.safeParse({action:'transfer',to:id,amount:1,revision:1}).success);
 assert.ok(!inventoryMutation.safeParse({action:'transfer',to:id,amount:1,revision:0}).success);
});
