import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveVotes,sceneSchema,publicView,fallback,clamp} from '../src/server/cycle-rules.js';
test('plurality determines outcome',()=>assert.deepEqual(resolveVotes([1,1,1,0,2]),{result:1,reason:'vote',counts:[1,3,1]}));
test('ties only include leaders',()=>assert.equal(resolveVotes([0,2],n=>n-1).result,2));
test('idle world can choose all three actions',()=>{for(const i of [0,1,2])assert.equal(resolveVotes([],()=>i).result,i);});
test('reject unsafe or ambiguous scene shapes',()=>{
 const scene=fallback(2,'Station',50);assert.ok(sceneSchema.safeParse(scene).success);
 assert.ok(!sceneSchema.safeParse({...scene,choices:['aa','aa','cc']}).success);
 assert.ok(!sceneSchema.safeParse({...scene,credits:500}).success);
});
test('ballots stay private and choices can change',()=>{
 const votes={a:1,b:0};votes.a=2;
 const v=publicView({votes,market:'hidden',faction:'private'} as any,'a');
 assert.deepEqual(v,{mine:2,total:2});
});
test('stock and reputation stay in range',()=>{assert.equal(clamp(-4,0,1000000),0);assert.equal(clamp(102,-100,100),100);});
