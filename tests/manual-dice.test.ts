import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recordNumeric,DiceError} from '../src/server/dice.js';
test('manual numeric rolls preserve entered values with modifiers',()=>{
 const r=recordNumeric('2d6+1d8-2',[3,5,2]);
 assert.equal(r.total,8);assert.deepEqual(r.groups.map(g=>g.values),[[3,5],[2]]);
});
test('numeric input rejects missing, extra, noninteger and invalid faces',()=>{
 for(const values of [[],[3],[3,4,5],[7,2],[0,2],[2.5,4]])assert.throws(()=>recordNumeric('2d6',values),DiceError);
 assert.equal(recordNumeric('d20-d4+2',[20,4]).total,18);
});
