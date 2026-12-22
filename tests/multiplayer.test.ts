import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {missionWeek,generateMission,missionPoints,ranked,timelineMatch,locationMatch,meetingPlayable,meetingSuggestion} from '../src/server/multiplayer-rules.js';
import {universe} from '../src/shared/universe.js';
import {newStory} from '../src/shared/story.js';
import {storySchema} from '../src/server/story-rules.js';
const at=(s:string)=>Date.parse(s);
test('weekly rollover Sunday 10:00 Amsterdam, winter and DST',()=>{
 const w=missionWeek(at('2026-12-20T08:59:59Z'));assert.equal(w.key,'2026-12-13');assert.equal(w.endsAt,at('2026-12-20T09:00:00Z'));
 assert.equal(missionWeek(w.endsAt).key,'2026-12-20');
 const spring=missionWeek(at('2027-03-28T07:59:59Z'));assert.equal(spring.endsAt-spring.startsAt,167*3600000);assert.equal(spring.endsAt,at('2027-03-28T08:00:00Z'));
 const fall=missionWeek(at('2027-10-31T08:59:59Z'));assert.equal(fall.endsAt-fall.startsAt,169*3600000);assert.equal(fall.endsAt,at('2027-10-31T09:00:00Z'));
});
test('missions generated consistently and change every week',()=>{
 const w=missionWeek(at('2026-12-20T09:00:00Z')),m=generateMission(w);assert.deepEqual(m,generateMission(w));assert.equal(m.objectives.length,3);assert.notEqual(m.title,generateMission(missionWeek(w.endsAt)).title);
});
test('leaderboard scores and ties',()=>{
 assert.equal(missionPoints(3,1),400);assert.equal(missionPoints(1,0),100);
 assert.deepEqual(ranked([{alias:'B',points:100},{alias:'A',points:100},{alias:'C',points:0}]).map(r=>[r.alias,r.rank]),[['A',1],['B',1],['C',3]]);
});
test('encounters need shared continuity, exact era/date and agreed location',()=>{
 const a={continuity:'Prime',era:'Network Age',date:'342 AC',location:'Veyra Station'},b={...a,date:' 342 ac '};
 assert.ok(timelineMatch(a,b));assert.ok(meetingPlayable(a,b,a));assert.ok(!timelineMatch(a,{...b,date:'343 AC'}));assert.ok(!timelineMatch(a,{...b,era:'Other'}));assert.ok(!timelineMatch(a,{...b,continuity:'Alternate'}));assert.ok(!locationMatch(a,{...b,location:'Nexara'}));assert.ok(!meetingPlayable(a,{...b,location:'Nexara'},a));assert.match(meetingSuggestion(a,{...b,location:'Nexara'}),/travel/i);
});
test('all original faction presets are valid and visible',()=>{
 assert.equal(universe.factions.length,6);assert.ok(universe.factions.some(f=>f.name==='Galax Rebellion'));assert.ok(universe.factions.some(f=>f.name==='Petrovski Industrial'&&f.affiliation==='Antagonist'));
 assert.match(universe.premise,/Petrovski Industrial/);assert.doesNotMatch(JSON.stringify(universe),/United Space Network|\bUSN\b/);
 for(const f of universe.factions)assert.ok(storySchema.safeParse({...newStory(),...f,visible:true,status:'active'}).success);
});

import {rollDice,d20Check} from '../src/server/dice.js';
test('d20 checks compare total to difficulty and reject damage dice',()=>{assert.deepEqual(d20Check(rollDice('1d20+3',()=>12),15),{difficulty:15,passed:true});assert.equal(d20Check(rollDice('1d20-1',()=>10),10).passed,false);assert.throws(()=>d20Check(rollDice('2d6',()=>3),10));});

test('Astronivar preserves the original default multiplayer continuity',()=>{
 const previous={continuity:' Living Galaxy Prime ',era:'The Network Age',date:'342 AC',location:'Veyra Station'};
 const renamed={...previous,continuity:'Astronivar Prime'};
 assert.ok(meetingPlayable(previous,renamed,previous));
 assert.ok(!timelineMatch(previous,{...renamed,continuity:'Custom timeline'}));
 assert.equal(universe.name,'Astronivar Nexus');
});
