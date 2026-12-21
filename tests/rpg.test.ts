import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rollDice,DiceError} from '../src/server/dice.js';
import {characterSchema,characterUpdateSchema} from '../src/server/character-rules.js';
import {canEditCharacter,canPlay,newSheet,type CharacterDraft} from '../src/shared/model.js';
const basic=():CharacterDraft=>({name:'Demo',species:'',career:'',biography:'',ownerId:null,status:'active',xpTotal:0,xpAvailable:0,sheet:newSheet()});
test('mixed dice arithmetic, individual outcomes and modifier',()=>{
 const faces=[2,5,7];const r=rollDice('2d6 + d8 - 3',()=>faces.shift()!);
 assert.deepEqual(r,{groups:[{sides:6,sign:1,values:[2,5]},{sides:8,sign:1,values:[7]}],modifier:-3,total:11});
 assert.equal(rollDice('d20-d4+2',(_min,max)=>max-1).total,18);
});
test('supported dice use cryptographically generated bounded faces',()=>{
 for(const sides of [2,4,6,8,10,12,20,100]){
  const r=rollDice('50d'+sides);assert.equal(r.groups[0].values.length,50);assert.ok(r.groups[0].values.every(v=>Number.isInteger(v)&&v>=1&&v<=sides));
 }
});
test('invalid, unbounded and non-dice expressions rejected',()=>{
 for(const expression of ['','2d7','0d6','51d6','25d6+26d6','1d6+alert(1)','7','2d6++1','2d6+10000','d6*2','d6+9999+9999','d6+'.repeat(21)+'d6']) assert.throws(()=>rollDice(expression),DiceError,expression);
});
test('invalid late terms are rejected before random generation',()=>{
 let called=false;assert.throws(()=>rollDice('d6+0d8',()=>{called=true;return 1;}));assert.equal(called,false);
});
test('character identity, XP, health, strain and ratings validation',()=>{
 const c=basic();assert.ok(characterSchema.safeParse(c).success);
 assert.ok(!characterSchema.safeParse({...c,name:'  '}).success);
 assert.ok(!characterSchema.safeParse({...c,xpTotal:1,xpAvailable:2}).success);
 assert.ok(!characterSchema.safeParse({...c,sheet:{...c.sheet,health:11}}).success);
 assert.ok(!characterSchema.safeParse({...c,sheet:{...c.sheet,strain:11}}).success);
 assert.ok(!characterSchema.safeParse({...c,sheet:{...c.sheet,attributes:[{name:'Agility',value:1},{name:'agility',value:2}]}}).success);
 assert.ok(!characterUpdateSchema.safeParse({character:c,revision:0}).success);
});
test('players edit only their own active sheets, not archived sheets; GMs manage all',()=>{
 assert.ok(canPlay('player'));assert.ok(!canPlay('spectator'));
 assert.ok(canEditCharacter('player','a','a','active'));
 assert.ok(!canEditCharacter('player','a','b','active'));
 assert.ok(!canEditCharacter('player','a','a','retired'));
 assert.ok(!canEditCharacter('player','a','a','deceased'));
 assert.ok(!canEditCharacter('spectator','a','a','active'));
 for(const r of ['admin','gm','assistant_gm'] as const)assert.ok(canEditCharacter(r,'a',null,'retired'));
});
