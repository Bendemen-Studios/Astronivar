import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyHolding,freshHolding,validSite,canManageHolding,holdingAction,createHolding,dayAt,nextDay} from '../src/server/property-rules.js';
const day='2026-12-22',revision=1;
test('property types require compatible locations; input cannot override pricing',()=>{
 assert.ok(validSite('estate','station'));assert.ok(validSite('colony','moon'));assert.ok(!validSite('station','planet'));assert.ok(!validSite('colony','station'));
 assert.equal(holdingAction.safeParse({action:'sell',quantity:1,revision,price:999}).success,false);
 assert.equal(holdingAction.safeParse({action:'staff',workers:-1,revision}).success,false);
 assert.equal(createHolding.safeParse({id:'invalid',name:'test',kind:'station',site:'invalid',owner:'treasury'}).success,false);
});
test('only GM or active automatic owner can mutate; paused mode blocks all',()=>{
 assert.ok(canManageHolding(true,false,false,false,false));
 assert.ok(!canManageHolding(false,true,false,false,true));
 assert.ok(canManageHolding(false,true,true,false,true));
 assert.ok(!canManageHolding(false,true,true,false,false));
 assert.ok(!canManageHolding(true,true,true,true,true));
 assert.ok(!canManageHolding(false,false,true,false,true));
});
test('staffing, upkeep, stock, inhabitants and credit balance follow deterministic rules',()=>{
 const initial=freshHolding(),hired=applyHolding('colony',initial,{action:'staff',workers:5,revision},1000,day);
 assert.equal(hired.balance,500);assert.equal(initial.workers,0);
 const run=applyHolding('colony',hired.state,{action:'cycle',revision},hired.balance,day);
 assert.equal(run.delta,5);assert.equal(run.state.stock,2);assert.equal(run.state.population,10);assert.equal(run.state.condition,99);
 assert.throws(()=>applyHolding('colony',run.state,{action:'cycle',revision},run.balance,day),/already/);
 const sale=applyHolding('colony',run.state,{action:'sell',quantity:2,revision},run.balance,day);
 assert.equal(sale.delta,30);assert.equal(sale.state.stock,0);
 const repair=applyHolding('colony',sale.state,{action:'maintain',revision},sale.balance,day);assert.equal(repair.delta,-20);assert.equal(repair.state.condition,100);
 assert.throws(()=>applyHolding('colony',initial,{action:'staff',workers:6,revision},10000,day),/capacity/);
 const upgrade=applyHolding('colony',initial,{action:'upgrade',revision},3000,day);assert.equal(upgrade.delta,-3000);assert.equal(upgrade.state.level,2);
});
test('failed upkeep halts production, repair is funded, stock/sales and liquidation bounded',()=>{
 const s={...freshHolding(),workers:5,stock:1000,condition:5};
 const failed=applyHolding('station',s,{action:'cycle',revision},0,day);assert.equal(failed.state.condition,0);assert.equal(failed.delta,0);assert.equal(failed.state.population,0);
 const stopped=applyHolding('station',failed.state,{action:'cycle',revision},1000,'2026-12-23');assert.equal(stopped.state.condition,0);assert.equal(stopped.delta,0);
 assert.throws(()=>applyHolding('station',failed.state,{action:'maintain',revision},1999,day),/Insufficient/);
 const sold=applyHolding('station',s,{action:'sell',quantity:40,revision},0,day);assert.throws(()=>applyHolding('station',sold.state,{action:'sell',quantity:1,revision},0,day),/limit/);
 const liquidate=applyHolding('station',s,{action:'liquidate',revision},0,day);assert.equal(liquidate.delta,3400);assert.equal(liquidate.archived,true);assert.equal(liquidate.state.stock,0);
 assert.equal(dayAt(nextDay(day)),'2026-12-23');
});
