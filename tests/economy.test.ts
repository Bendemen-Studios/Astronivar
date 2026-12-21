import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {marketPrices,quoteTrade,tradeTotal,newMarket} from '../src/shared/economy.js';
import {MAX_CREDITS,MAX_ITEMS} from '../src/shared/model.js';
const m={...newMarket(),reputation:0};
test('scarcity rises as stock decreases, and overstock reduces prices',()=>{
 const full=marketPrices(100,100,100,100,0,false),low=marketPrices(100,20,100,100,0,false),high=marketPrices(100,200,100,100,0,false);
 assert.ok(low.buyPrice>full.buyPrice&&full.buyPrice>high.buyPrice);
 assert.ok(low.sellPrice>full.sellPrice&&full.sellPrice>high.sellPrice);
});
test('events, faction reputation and black market alter quotes',()=>{
 const neutral=marketPrices(100,100,100,100,0,false);
 const friendly=marketPrices(100,100,100,100,100,false);
 const hostile=marketPrices(100,100,100,100,-100,false);
 assert.ok(friendly.buyPrice<neutral.buyPrice&&hostile.buyPrice>neutral.buyPrice);
 assert.ok(friendly.sellPrice>neutral.sellPrice&&hostile.sellPrice<neutral.sellPrice);
 assert.ok(marketPrices(100,100,100,200,0,false).buyPrice>neutral.buyPrice);
 assert.ok(marketPrices(100,100,100,100,0,true).buyPrice>neutral.buyPrice);
});
test('bulk buy and immediate resale cannot create credits',()=>{
 for(const qty of [1,10,75,100]){
  const buy=quoteTrade(m,'buy',qty),sell=quoteTrade({...m,stock:buy.stock},'sell',qty);
  assert.ok(buy.total>=sell.total);assert.equal(sell.stock,m.stock);
 }
});
test('quotes enforce stock, capacity, integers and total limits',()=>{
 assert.throws(()=>quoteTrade(m,'buy',101));assert.throws(()=>quoteTrade(m,'sell',MAX_ITEMS));
 for(const qty of [0,-1,1.1,Infinity,NaN])assert.throws(()=>quoteTrade(m,'buy',qty));
 assert.throws(()=>tradeTotal(MAX_CREDITS,2));assert.equal(tradeTotal(10,4),40);
});
test('bounds keep prices positive and safe',()=>{
 const x=marketPrices(MAX_CREDITS,0,1,400,-100,true);
 assert.ok(x.buyPrice<=MAX_CREDITS&&x.sellPrice<=MAX_CREDITS);
 assert.ok(marketPrices(1,MAX_ITEMS,1,25,100,false).sellPrice>=1);
});
