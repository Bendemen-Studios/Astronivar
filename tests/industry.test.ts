import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newIndustry,build,runCycle,marketTrade,fulfillContract,dailyContract,prices,validateSale,industryAction,canIndustryManage,STOCK_LIMIT} from '../src/server/industry-rules.js';
const day='2026-12-22',id='00000000-0000-4000-8000-000000000001';
test('site restrictions, construction cost, fixed production chains and once-daily cycle',()=>{
 const s=newIndustry();assert.throws(()=>build(s,'mine','station',id,10000));assert.throws(()=>build(s,'mine','planet',id,0));assert.equal(s.facilities.length,0);
 let balance=build(s,'mine','planet',id,10000);balance=build(s,'refinery','planet',id,balance);balance=build(s,'factory','planet',id,balance);
 assert.equal(balance,3600);assert.throws(()=>build(s,'mine','planet',id,balance));assert.throws(()=>build(s,'estate','planet','other',balance));
 runCycle(s,day);assert.deepEqual(s.stock,{ore:4,alloy:1,components:2,services:0});assert.throws(()=>runCycle(s,day));runCycle(s,'2026-12-23');assert.equal(s.stock.components,4);
});
test('input shortage and storage caps do not destroy inputs or create goods',()=>{
 const s=newIndustry();build(s,'factory','station',id,4000);runCycle(s,day);assert.equal(s.stock.components,0);
 s.stock.alloy=10;s.stock.components=STOCK_LIMIT;runCycle(s,'2026-12-23');assert.equal(s.stock.alloy,10);
});
test('NPC markets price competition, cap volume and reject insufficient credits or stock',()=>{
 assert.ok(prices('ore',8,0).sell<prices('ore',1,0).sell);assert.ok(prices('ore',1,50).buy<prices('ore',1,0).buy);
 const s=newIndustry();assert.throws(()=>marketTrade(s,day,'ore',1,'buy',0,1));assert.throws(()=>marketTrade(s,day,'ore',1,'sell',1000,1));
 const trade=marketTrade(s,day,'ore',40,'buy',10000,1);assert.equal(s.stock.ore,40);assert.equal(trade.balance,9000);assert.throws(()=>marketTrade(s,day,'ore',1,'sell',trade.balance,1));
 assert.equal(marketTrade(s,'2026-12-23','ore',1,'sell',trade.balance,1).balance,9017);
});
test('daily contracts deterministic, actual stock required, influence awarded only once',()=>{
 const s=newIndustry(),c=dailyContract(id,day);assert.deepEqual(c,dailyContract(id,day));assert.throws(()=>fulfillContract(s,id,day,0));
 s.stock[c.resource]=c.quantity;assert.equal(fulfillContract(s,id,day,10).balance,10+c.reward);assert.equal(s.influence,2);assert.equal(s.stock[c.resource],0);assert.throws(()=>fulfillContract(s,id,day,0));
});
test('alliance exchange conserves both credits and stock and checks capacity and balance',()=>{
 const a=newIndustry(),b=newIndustry();a.stock.ore=5;
 assert.throws(()=>validateSale(a,b,'ore',3,50,100,49));assert.equal(a.stock.ore,5);assert.equal(b.stock.ore,0);
 assert.throws(()=>validateSale(a,b,'ore',-1,50,100,100));b.stock.ore=STOCK_LIMIT;assert.throws(()=>validateSale(a,b,'ore',3,50,100,100));b.stock.ore=2;
 assert.deepEqual(validateSale(a,b,'ore',3,50,100,100),{seller:150,buyer:50});assert.equal(a.stock.ore+b.stock.ore,7);
});
test('manual GM, eligible automatic owner and no access for spectators or expired plans',()=>{
 assert.ok(canIndustryManage(true,false,false,false,false));assert.ok(!canIndustryManage(false,true,false,true,false));assert.ok(canIndustryManage(false,true,true,true,false));assert.ok(!canIndustryManage(false,true,true,false,false));assert.ok(!canIndustryManage(false,false,true,true,false));assert.ok(!canIndustryManage(true,true,true,true,true));
 assert.ok(!industryAction.safeParse({action:'offer',allianceId:id,resource:'ore',quantity:1,price:-1,revision:0}).success);
 assert.ok(!industryAction.safeParse({action:'market',resource:'credits',quantity:1,side:'buy',revision:0}).success);
 assert.ok(!industryAction.safeParse({action:'cycle',revision:0,extra:true}).success);
});
test('industry migration is additive and uses explicit cross-campaign references',async()=>{
 const {readFile}=await import('node:fs/promises'),sql=await readFile(new URL('../migrations/020_galactic_empires.sql',import.meta.url),'utf8');
 assert.doesNotMatch(sql,/\b(DROP|ALTER|TRUNCATE|GENERATED)\b/i);assert.match(sql,/FOREIGN KEY \(seller_campaign_id\)/);assert.match(sql,/FOREIGN KEY \(buyer_campaign_id\)/);assert.match(sql,/REFERENCES multiplayer_links/);
});
