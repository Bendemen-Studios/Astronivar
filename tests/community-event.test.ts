import {test} from 'node:test';
import assert from 'node:assert/strict';
import {eventSchedule,eventDay,registrationOpen,featuredWindow,fallbackEvent,fallbackScene,rollEvent,settleChapter,canAct,sceneSchema} from '../src/server/community-event-rules.js';
import {generateOpening,generateScene,generateOutcome} from '../src/server/community-event-ai.js';
import type {EventChapter} from '../src/shared/community-event.js';
const at=(s:string)=>Date.parse(s);
test('monthly window uses first Sunday 10 Amsterdam and seven days, including DST and year rollover',()=>{
 const jan=eventSchedule(at('2027-01-02T18:00:00Z'));assert.equal(jan.window.key,'2027-01');assert.equal(jan.window.startsAt,at('2027-01-03T09:00:00Z'));assert.equal(jan.window.endsAt,at('2027-01-10T09:00:00Z'));assert.deepEqual(jan.next,jan.window);
 const summer=eventSchedule(at('2027-07-04T08:00:00Z'));assert.equal(summer.window.startsAt,at('2027-07-04T08:00:00Z'));assert.equal(summer.window.endsAt,at('2027-07-11T08:00:00Z'));assert.equal(summer.next.key,'2027-08');
 assert.equal(eventSchedule(at('2026-12-21T12:00:00Z')).next.key,'2027-01');
});
test('daily chapter deadlines reject early, stale, and late actions',()=>{
 const w=eventSchedule(at('2027-01-04T08:59:59Z')).window;
 assert.equal(eventDay(w,w.startsAt-1),null);assert.equal(eventDay(w,w.startsAt)?.day,1);assert.equal(eventDay(w,w.startsAt+86400000)?.day,2);assert.equal(eventDay(w,w.endsAt-1)?.day,7);assert.equal(eventDay(w,w.endsAt),null);
 const chapter:EventChapter={...fallbackScene(fallbackEvent(w.key),1),...eventDay(w,w.startsAt)!,source:'rules'};
 assert.ok(canAct(w,chapter,1,w.startsAt));assert.ok(!canAct(w,chapter,2,w.startsAt));assert.ok(!canAct(w,chapter,1,chapter.closesAt));assert.ok(!canAct(w,null,1,w.startsAt));
});
test('role bonus and server d20 determine success without campaign stats',()=>{
 const choice={text:'Repair relay',role:'Engineer' as const,difficulty:12};
 assert.deepEqual(rollEvent('Engineer',choice,()=>9),{die:9,bonus:3,passed:true});assert.deepEqual(rollEvent('Diplomat',choice,()=>9),{die:9,bonus:0,passed:false});
});
test('majority decisions settle only winning choice successes, ties deterministic, no votes no invented action',()=>{
 const ch:EventChapter={...fallbackScene(fallbackEvent('2027-01'),1),day:1,closesAt:10,source:'rules'};
 const r=settleChapter(ch,[1,3,2],[1,2,2]);assert.equal(r.choice,ch.choices[1].text);assert.equal(r.votes,6);assert.equal(r.successes,2);assert.match(r.outcome,/succeeded/);
 assert.equal(settleChapter(ch,[2,2,0],[0,2,0]).choice,ch.choices[0].text);
 assert.equal(settleChapter(ch,[0,0,0],[0,0,0]).choice,null);
});
test('valid local AI opening, scene and outcome; invalid output safely falls back; prompts contain no user data',async()=>{
 const env={NOTETAKER_PROVIDER:'ollama',OLLAMA_BASE_URL:'http://127.0.0.1:11434',OLLAMA_STORY_MODEL:'test-model'};
 const st=fallbackEvent('2027-01'),scene=fallbackScene(st,1),opening={title:'Relay Rescue',premise:'A local crew explores a damaged signal relay.'};
 let sent:any;const mock=(value:unknown)=>async(_url:any,options:any)=>{sent=JSON.parse(options.body);return new Response(JSON.stringify({done:true,response:JSON.stringify(value)}));};
 assert.deepEqual(await generateOpening('2027-01',mock(opening),env),opening);assert.equal(sent.model,'test-model');assert.deepEqual(await generateScene(st,1,mock(scene),env),scene);assert.match(sent.prompt,/Fictional context/);
 const outcome=settleChapter({...scene,day:1,closesAt:0,source:'rules'},[1,0,0],[1,0,0]);assert.deepEqual(await generateOutcome(st,outcome,false,mock({outcome:'The relay is restored and the crew continues.'}),env),{outcome:'The relay is restored and the crew continues.'});
 assert.equal(await generateScene(st,1,mock({...scene,choices:[...scene.choices,{...scene.choices[0]}]}),env),null);assert.equal(await generateOpening('2027-01',mock(opening),{}),null);
 assert.ok(!sceneSchema.safeParse({...scene,choices:[scene.choices[0],scene.choices[0],scene.choices[0]]}).success);
});
test('migration only references users and community tables, no private campaign foreign keys or destructive DDL',async()=>{
 const {readFile}=await import('node:fs/promises');const sql=await readFile(new URL('../migrations/018_community_events.sql',import.meta.url),'utf8');
 assert.match(sql,/PRIMARY KEY \(event_key,chapter_no,user_id\)/);assert.doesNotMatch(sql,/REFERENCES (campaigns|characters|ships)|\b(DROP TABLE|TRUNCATE|ALTER TABLE)\b/i);
});

test('registration opens fourteen Amsterdam calendar days before start and closes exactly at start',()=>{
 const now=at('2026-12-22T10:00:00Z'),schedule=eventSchedule(now),w=featuredWindow(schedule,now);
 assert.equal(w.key,'2027-01');assert.equal(w.registrationOpensAt,at('2026-12-20T09:00:00Z'));
 assert.ok(!registrationOpen(w,w.registrationOpensAt-1));assert.ok(registrationOpen(w,w.registrationOpensAt));assert.ok(registrationOpen(w,w.startsAt-1));assert.ok(!registrationOpen(w,w.startsAt));
 const april=eventSchedule(at('2027-04-01T10:00:00Z')).window;
 assert.equal(april.registrationOpensAt,at('2027-03-21T09:00:00Z'));assert.equal(april.startsAt,at('2027-04-04T08:00:00Z'));
});
