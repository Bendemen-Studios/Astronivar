import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newIntelligence,createEvent,addMemory,settleEvent,tally,publicNpc,DAY} from '../src/server/intelligence-rules.js';
test('story events vary by chapter, preserve continuity and have a fixed 24-hour voting window',()=>{
 const first=createEvent('campaign',1,100),second=createEvent('campaign',2,100,'Prior consequence');
 assert.notEqual(first.title,second.title);assert.equal(first.deadline,100+DAY);assert.ok(second.description.includes('Prior consequence'));assert.equal(first.choices.length,3);assert.equal(first.effects.length,3);
});
test('votes count only current eligible users; ties resolve deterministically; outcomes persist',()=>{
 const s=newIntelligence();s.event=createEvent('campaign',1,0);s.event.votes={a:1,b:2,removed:0,invalid:10};
 const eligible=new Set(['a','b','invalid']);assert.deepEqual(tally(s.event,eligible),[0,1,1]);
 const effect=s.event.effects[1];settleEvent(s,eligible,100);assert.equal(s.event,null);assert.equal(s.chapter,2);assert.equal(s.history[0].effect,effect);assert.ok(s.memory[0].text.includes(effect));assert.equal(s.nextAt,100+DAY);
});
test('no intervention when there are no eligible voters; manual GM choice overrides votes',()=>{
 const s=newIntelligence();s.event=createEvent('campaign',1,0);s.event.votes={removed:2};settleEvent(s,new Set(),100);assert.equal(s.history[0].choice,'No decision');
 s.event=createEvent('campaign',2,200);const chosen=s.event.choices[2];s.event.votes={a:0};assert.throws(()=>settleEvent(s,new Set(['a']),200,99));settleEvent(s,new Set(['a']),200,2);assert.equal(s.history[1].choice,chosen);
});
test('campaign memory retains the latest 50 entries; NPC context never includes GM-only notes',()=>{
 const s=newIntelligence();for(let i=0;i<60;i++)addMemory(s,'Fact '+i,i);
 assert.equal(s.memory.length,50);assert.equal(s.memory[0].text,'Fact 10');assert.equal(s.memory.at(-1)?.source,'gm');
 assert.deepEqual(publicNpc({name:'Contact',description:'Public',gmNotes:'Private',location:'Station',affiliation:'Neutral',condition:'Active',reward:'Secret'}),{name:'Contact',description:'Public',location:'Station',affiliation:'Neutral',condition:'Active'});
});
test('migration is additive and uses MariaDB 10.11-compatible DDL',async()=>{
 const {readFile}=await import('node:fs/promises');
 const sql=await readFile(new URL('../migrations/016_intelligent_universe.sql',import.meta.url),'utf8');
 assert.match(sql,/CREATE TABLE IF NOT EXISTS campaign_intelligence/);
 assert.match(sql,/ADD COLUMN IF NOT EXISTS npc_name VARCHAR\(120\) NULL/);
 assert.doesNotMatch(sql,/\b(DROP|DELETE FROM|TRUNCATE|GENERATED ALWAYS)\b/i);
});
