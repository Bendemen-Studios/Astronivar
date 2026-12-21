import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rollNarrative,narrativeFormula} from '../src/server/narrative-dice.js';
import {NARRATIVE_DICE,type NarrativeDie,type NarrativeCounts} from '../src/shared/model.js';
import {DiceError} from '../src/server/dice.js';
test('every die has correct number of equiprobable faces and symbol frequencies',()=>{
 const expect:Record<NarrativeDie,[number,Partial<NarrativeCounts>]>={
  boost:[6,{success:2,advantage:4}],
  ability:[8,{success:5,advantage:5}],
  proficiency:[12,{success:9,advantage:8,triumph:1}],
  setback:[6,{failure:2,threat:2}],
  difficulty:[8,{failure:4,threat:6}],
  challenge:[12,{failure:8,threat:8,despair:1}],
  force:[12,{light:8,dark:8}]
 };
 for(const die of NARRATIVE_DICE){
  const [size,expected]=expect[die],totals:Partial<NarrativeCounts>={};let idx=0;
  const r=rollNarrative({[die]:size},(min,max)=>{assert.equal(min,0);assert.equal(max,size);return idx++;});
  assert.equal(r.faces.length,size);
  for(const [key,value] of Object.entries(r.counts))if(value)totals[key as keyof NarrativeCounts]=value;
  assert.deepEqual(totals,expected,die);
 }
});
test('opposing symbols cancel but triumph and despair remain independent',()=>{
 // One triumph and one despair; ability success+advantage; difficulty failure+threat.
 const indexes=[6,11,7,11];const r=rollNarrative({ability:1,proficiency:1,difficulty:1,challenge:1},()=>indexes.shift()!);
 assert.equal(r.netSuccess,0);assert.equal(r.netAdvantage,0);assert.equal(r.check,'failure');
 assert.equal(r.counts.triumph,1);assert.equal(r.counts.despair,1);
});
test('triumph contributes one success; despair contributes one failure',()=>{
 assert.equal(rollNarrative({proficiency:1},()=>11).check,'success');
 assert.equal(rollNarrative({challenge:1},()=>11).netSuccess,-1);
});
test('Force-only and mixed rolls keep light and dark pips independent',()=>{
 const indexes=[6,11];const f=rollNarrative({force:2},()=>indexes.shift()!);
 assert.equal(f.check,'force');assert.equal(f.counts.light,2);assert.equal(f.counts.dark,2);assert.equal(f.netSuccess,0);
 const mixed=rollNarrative({ability:1,force:1},()=>1);assert.equal(mixed.check,'success');assert.equal(mixed.counts.dark,1);
});
test('pool validates keys, bounds, integers and total before rolling',()=>{
 for(const bad of [{},{force:51},{boost:30,ability:21},{boost:-1},{boost:1.5},{bogus:1},{force:'2'}]){
  assert.throws(()=>rollNarrative(bad as any,()=>{throw new Error('random called before validation');}),DiceError);
 }
 const r=rollNarrative({ability:2,difficulty:1},()=>0);assert.equal(narrativeFormula(r.pool),'2 ability, 1 difficulty');assert.equal(r.check,'failure');
});
