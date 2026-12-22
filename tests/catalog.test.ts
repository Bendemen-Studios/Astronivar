import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {catalog,coreCatalog} from '../src/shared/catalog.js';
import {itemSchema} from '../src/server/asset-rules.js';
import {shipSchema} from '../src/server/galaxy-rules.js';
import {defaultShipStats} from '../src/shared/model.js';
test('catalog completeness within bundled snapshot and unique IDs',()=>{
 assert.equal(catalog.filter(x=>x.kind==='ship').length,12);
 assert.equal(catalog.filter(x=>x.kind==='vehicle').length,8);
 assert.equal(catalog.filter(x=>x.kind==='item').length,24);
 assert.equal(new Set(catalog.map(x=>x.id)).size,catalog.length);
});
test('Petrovski Industrial ship designations retain catalog identifiers',()=>{
 assert.equal(catalog.find(x=>x.id==='lg-ship-5')?.model,'PI B-90');
 assert.equal(catalog.find(x=>x.id==='lg-ship-6')?.model,'PI R-6');
 assert.ok(catalog.every(x=>!x.model.startsWith('USN ')));
});
test('all catalog entries fit existing asset validation',()=>{
 for(const x of catalog){
  if(x.kind==='item')assert.ok(itemSchema.safeParse({name:x.name,category:x.category,description:'',quantity:1,equipped:0,unitValue:0}).success,x.name);
  else assert.ok(shipSchema.safeParse({name:x.name,shipClass:x.model||x.category,ownerCharacterId:null,locationId:null,status:'docked',stats:defaultShipStats(),notes:'',crew:[],upgrades:[]}).success,x.name);
 }
});

test('bundled catalogs do not contain recognizable legacy franchise references or external sources',()=>{
 const legacy=/star\s*wars|lightsaber|\bjedi\b|\bsith\b|tatooine|coruscant|mandalor|wookiee|death\s*star|stormtrooper|millennium\s*falcon|x[- ]wing|tie\s*fighter|r2-d2|c-3po/i;
 for(const entry of [...catalog,...coreCatalog]){assert.doesNotMatch([entry.name,entry.category,entry.model].join(' '),legacy);assert.equal(entry.source,'');}
});
