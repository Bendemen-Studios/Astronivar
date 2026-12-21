import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recordNumeric,DiceError} from '../src/server/dice.js';
import {recordNarrative} from '../src/server/narrative-dice.js';
test('physical Star Wars symbols are recorded without fabricating faces, with correct cancellation',()=>{
 const r=recordNarrative({success:3,failure:1,advantage:1,threat:2,triumph:1,despair:1});
 assert.equal(r.netSuccess,2);assert.equal(r.netAdvantage,-1);assert.equal(r.check,'success');
 assert.equal(r.counts.triumph,1);assert.equal(r.counts.despair,1);
 assert.deepEqual(r.faces,[]);assert.ok(Object.values(r.pool).every(n=>n===0));
});
test('all blank physical dice are a failed check, not an automatic reroll',()=>{
 const r=recordNarrative({});assert.equal(r.check,'failure');assert.equal(r.netSuccess,0);
});
test('physical Force only results do not imply failure',()=>{
 const r=recordNarrative({light:2,dark:3},true);assert.equal(r.check,'force');assert.equal(r.counts.light,2);assert.equal(r.counts.dark,3);
 assert.throws(()=>recordNarrative({light:2,success:1},true),DiceError);
 assert.throws(()=>recordNarrative({},true),DiceError);
});
test('manual narrative symbols enforce integer count, maximum total and known symbols',()=>{
 for(const bad of [{success:-1},{failure:0.5},{advantage:101},{light:50,dark:51},{triumph:51},{bad:1}])assert.throws(()=>recordNarrative(bad as any),DiceError);
});
test('manual numeric rolls preserve entered values with modifiers',()=>{
 const r=recordNumeric('2d6+1d8-2',[3,5,2]);
 assert.equal(r.total,8);assert.deepEqual(r.groups.map(g=>g.values),[[3,5],[2]]);
});
test('numeric input rejects missing, extra, noninteger and invalid faces',()=>{
 for(const values of [[],[3],[3,4,5],[7,2],[0,2],[2.5,4]])assert.throws(()=>recordNumeric('2d6',values),DiceError);
 assert.equal(recordNumeric('d20-d4+2',[20,4]).total,18);
});
