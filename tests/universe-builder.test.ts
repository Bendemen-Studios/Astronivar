import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {universeCreationSchema,universeUpdateSchema,initialFactions,universeFromRow,shareSetting,narratorSetting} from '../src/server/universe-builder-rules.js';
import {coreAtlas} from '../src/server/galaxy-rules.js';
import {createEvent} from '../src/server/intelligence-rules.js';
import {coreCatalog} from '../src/shared/catalog.js';
const draft={name:'The Quiet Expanse',premise:'Independent explorers seek a lost route.',technology:'No FTL except gates',tone:'Exploration'};
test('custom setting input is bounded and Nexus remains the default legacy setting',()=>{
 assert.equal(universeFromRow({}).kind,'nexus');
 assert.ok(initialFactions('nexus').length>0);
 assert.deepEqual(initialFactions('custom'),[]);
 assert.ok(universeCreationSchema.safeParse({kind:'custom',...draft}).success);
 assert.ok(!universeCreationSchema.safeParse({kind:'custom',...draft,premise:''}).success);
 assert.ok(!universeCreationSchema.safeParse({kind:'custom',...draft,name:'a'.repeat(121)}).success);
 assert.ok(!universeCreationSchema.safeParse({kind:'nexus',...draft}).success);
 assert.ok(!universeUpdateSchema.safeParse({...draft,revision:1,kind:'nexus'}).success);
 assert.ok(!universeUpdateSchema.safeParse({...draft,revision:0}).success);
 assert.ok(universeUpdateSchema.safeParse({...draft,revision:1}).success);
});
test('custom profile and roleplay content stay neutral',()=>{
 assert.deepEqual(universeFromRow({universe_kind:'custom',universe_name:draft.name,universe_premise:draft.premise,universe_technology:draft.technology,universe_tone:draft.tone,universe_revision:2}),{kind:'custom',revision:2,...draft});
 assert.match(narratorSetting('custom'),/custom setting/);
 assert.equal(shareSetting('nexus','custom'),false);
 assert.equal(shareSetting('custom','custom'),true);
 const atlas=coreAtlas('Frontier outpost');
 assert.equal(atlas.locations.length,61);assert.equal(new Set(atlas.locations.map(l=>l.name.toLowerCase())).size,61);
 assert.equal(atlas.routes.length,75);
 assert.ok(atlas.routes.every(r=>atlas.locations.some(l=>l.name===r.a)&&atlas.locations.some(l=>l.name===r.b)));
 for(let chapter=1;chapter<=4;chapter++)assert.doesNotMatch(JSON.stringify(createEvent('test',chapter,Date.now(),undefined,true)),/Petrovski|resistance frequency/i);
 assert.doesNotMatch(JSON.stringify(coreCatalog),/Veyra|Concord|Hearthward|Meridian|Aster|Galax G-|Drift D-/i);
});

test('migration adds nullable custom lore and a backwards-compatible Nexus default',()=>{
 const sql=readFileSync(new URL('../migrations/026_universe_builder.sql',import.meta.url),'utf8');
 assert.match(sql,/ALTER TABLE campaigns/);
 assert.equal((sql.match(/ADD COLUMN IF NOT EXISTS/g)||[]).length,6);
 assert.match(sql,/DEFAULT 'nexus'/);
 assert.doesNotMatch(sql,/DROP|DELETE|GENERATED ALWAYS|UPDATE campaigns/i);
});
