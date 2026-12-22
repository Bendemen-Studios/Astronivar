import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectToolkit,toolkitUpdate,houseRulesSchema} from '../src/server/toolkit-rules.js';
import {defaultHouseRules,defaultGmPrep} from '../src/shared/toolkit.js';
import {recordNumeric,d20Check} from '../src/server/dice.js';
test('default house rules preserve original d20 thresholds; custom natural outcomes are explicit',()=>{
 const r=defaultHouseRules();assert.deepEqual([r.easy,r.standard,r.hard],[10,15,20]);
 assert.equal(d20Check(recordNumeric('1d20-15',[20]),15).passed,false);
 assert.equal(d20Check(recordNumeric('1d20-15',[20]),15,true).passed,true);
 assert.equal(d20Check(recordNumeric('1d20+20',[1]),15,true).passed,false);
 assert.equal(d20Check(recordNumeric('1d20+20',[1]),15).passed,true);
 assert.throws(()=>d20Check(recordNumeric('2d20',[20,20]),15,true));
});
test('private preparation is never projected to players; payload is fully validated',()=>{
 const rules={...defaultHouseRules(),easy:8,standard:12,hard:18},prep={...defaultGmPrep(),privateNotes:'SECRET'};
 const row={revision:3,public_rules:JSON.stringify(rules),gm_prep:JSON.stringify(prep)};
 assert.equal(projectToolkit(row,false).prep,null);assert.equal(projectToolkit(row,true).prep?.privateNotes,'SECRET');
 assert.equal(projectToolkit(undefined,true).revision,0);
 assert.ok(toolkitUpdate.safeParse({revision:3,rules,prep}).success);
 assert.ok(!toolkitUpdate.safeParse({revision:3,rules,prep:{...prep,checklist:[{text:'',done:false}]}}).success);
 assert.ok(!houseRulesSchema.safeParse({...rules,easy:20}).success);
 assert.ok(!houseRulesSchema.safeParse({...rules,hard:99}).success);
});
