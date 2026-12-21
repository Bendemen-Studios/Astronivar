import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newSheet,type CharacterDraft} from '../src/shared/model.js';
import {archetypes,skillNames,initialProgression,levelFor,rankLimit,skillBonus,skillFormula,combatProfile,achievements} from '../src/shared/progression.js';
import {startSheet,preserveManaged,applyProgression,progressionAction,rewardProgression,applyDamage} from '../src/server/progression-rules.js';
import {characterSchema} from '../src/server/character-rules.js';
import {recordNumeric,d20Check} from '../src/server/dice.js';
const fresh=():CharacterDraft=>({name:'Test',species:'Human',career:'Engineer',biography:'',sheet:startSheet(newSheet(),{archetype:'Engineer',specialty:'Engineering'},true),ownerId:null,status:'active',xpTotal:100,xpAvailable:100});
const train={action:'train',skill:'Engineering',revision:1} as const;
test('wizard presets, optional legacy migration and strict validated progression',()=>{
 for(const a of archetypes){const s=startSheet(newSheet(),{archetype:a,specialty:'Piloting'},true);assert.ok(s.health>=10);assert.ok(characterSchema.safeParse({...fresh(),sheet:s}).success);}
 const prior={...newSheet(),health:3,notes:'Old notes',attributes:[{name:'Custom',value:42}]};
 const adopted=startSheet(prior,{archetype:'Medic',specialty:'Medicine'},false);assert.equal(adopted.health,3);assert.deepEqual(adopted.attributes,prior.attributes);assert.equal(adopted.notes,'Old notes');assert.throws(()=>startSheet(adopted,{archetype:'Medic',specialty:'Medicine'},false));
 assert.ok(!progressionAction.safeParse({action:'train',skill:'fake',revision:1}).success);
});
test('level thresholds and XP training enforce escalating spend and rank ceiling',()=>{
 assert.equal(levelFor(0),1);assert.equal(levelFor(99),1);assert.equal(levelFor(100),2);assert.equal(levelFor(1e9),20);assert.equal(rankLimit(1e9),5);
 const c=fresh(),a=applyProgression(c,train,false,false,'2026-12-21'),b=applyProgression(a,train,false,false,'2026-12-21');
 assert.equal(a.xpAvailable,75);assert.equal(b.xpAvailable,25);assert.equal(b.sheet.progression!.ranks.Engineering,2);assert.equal(c.xpAvailable,100);assert.throws(()=>applyProgression(b,train,false,false,'2026-12-21'));
 assert.throws(()=>applyProgression({...c,xpAvailable:0},train,false,false,'2026-12-21'));assert.throws(()=>applyProgression({...c,status:'retired'},train,true,false,'2026-12-21'));
});
test('managed sheet guards prevent forged ranks and healing; older field omissions preserve progression',()=>{
 const c=fresh(),forged=structuredClone(c);forged.sheet.progression!.ranks.Engineering=5;assert.throws(()=>preserveManaged(c,forged,false));
 const damaged=structuredClone(c);damaged.sheet.health=2;assert.throws(()=>preserveManaged(c,damaged,false));preserveManaged(c,damaged,true);
 const old=structuredClone(c);delete old.sheet.progression;preserveManaged(c,old,false);assert.deepEqual(old.sheet.progression,c.sheet.progression);
 const legacy={...c,sheet:newSheet()};assert.throws(()=>preserveManaged(legacy,c,false));
});
test('d20 skills account for class, specialty, ranks and wounds',()=>{
 const p=initialProgression('Engineer','Engineering');p.ranks.Engineering=2;p.wounds=1;assert.equal(skillBonus(p,'Engineering'),5);assert.equal(skillFormula(p,'Engineering'),'1d20+5');assert.equal(d20Check(recordNumeric(skillFormula(p,'Engineering'),[10]),15).passed,true);
 for(const s of skillNames)assert.ok(Number.isInteger(skillBonus(p,s)));
});
test('recovery requires manual GM or eligible automatic; once daily; damage and wounds bounded',()=>{
 const c=fresh();c.sheet=applyDamage(c.sheet,100);assert.equal(c.sheet.health,0);assert.equal(c.sheet.progression!.wounds,1);assert.equal(applyDamage(c.sheet,3).progression!.wounds,1);
 const rest={action:'rest',revision:1} as const;assert.throws(()=>applyProgression(c,rest,false,false,'2026-12-21'));
 const r=applyProgression(c,rest,false,true,'2026-12-21');assert.equal(r.sheet.health,5);assert.equal(r.sheet.progression!.wounds,0);assert.throws(()=>applyProgression(r,rest,true,true,'2026-12-21'));
 assert.throws(()=>applyProgression(c,{action:'wound',wounds:3,revision:1},false,true,'2026-12-21'));
});
test('equipment only uses equipped stock and does not stack armor',()=>{
 const c=fresh(),plain=combatProfile(c.sheet,[])!;
 const items=[{name:'Pulse carbine',category:'Weapon',equipped:1,quantity:1},{name:'Armor A',category:'Armor',equipped:1,quantity:1},{name:'Armor B',category:'Armor',equipped:2,quantity:2},{name:'Shield',category:'Defense',equipped:0,quantity:1}];
 const armed=combatProfile(c.sheet,items)!;assert.equal(armed.defense,plain.defense+2);assert.equal(armed.damageDie,8);assert.equal(armed.attackRange,6);assert.equal(plain.damageDie,4);assert.equal(combatProfile(newSheet(),items),null);
});
test('planetary reward increments XP and achievements without overflowing',()=>{
 const p=initialProgression('Medic');const reward=rewardProgression(p,100,50);assert.equal(reward.xpTotal,125);assert.equal(reward.xpAvailable,75);assert.equal(reward.progression.questsCompleted,1);assert.ok(achievements(reward.progression,125).includes('First Expedition'));assert.equal(rewardProgression(p,1e9,1e9).xpTotal,1e9);
});
