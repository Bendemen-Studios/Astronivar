import {test} from 'node:test';
import assert from 'node:assert/strict';
import {atlasLocations,atlasRoutes,defaultAtlas} from '../src/shared/atlas.js';
import {locationSchema} from '../src/server/galaxy-rules.js';
test('the 60-site original atlas has six regions, rich descriptions, distinct positions and complete navigation',()=>{
 assert.equal(atlasLocations.length,60);assert.equal(atlasRoutes.length,74);
 assert.equal(new Set(atlasLocations.map(x=>x.region)).size,6);
 assert.equal(new Set(atlasLocations.map(x=>x.name.toLowerCase())).size,60);
 assert.equal(new Set(atlasLocations.map(x=>x.x+','+x.y)).size,60);
 const counts=Object.fromEntries(['planet','moon','station','system','other'].map(k=>[k,atlasLocations.filter(x=>x.kind===k).length]));
 assert.deepEqual(counts,{planet:25,moon:10,station:13,system:7,other:5});
 for(const l of atlasLocations){assert.ok(locationSchema.safeParse(l).success);assert.ok(l.description.length>30);assert.equal(l.hidden,false);assert.equal(l.archived,false);}
 const names=new Set(atlasLocations.map(x=>x.name)),connections=new Map([...names].map(n=>[n,new Set<string>()]));
 for(const r of atlasRoutes){assert.ok(names.has(r.a)&&names.has(r.b)&&r.a!==r.b);assert.ok(Number.isInteger(r.hours)&&r.hours>0&&Number.isInteger(r.fuelCost)&&r.fuelCost>0);assert.ok(!connections.get(r.a)!.has(r.b));connections.get(r.a)!.add(r.b);connections.get(r.b)!.add(r.a);}
 const seen=new Set<string>(),queue=['Nexara'];while(queue.length){const n=queue.shift()!;if(seen.has(n))continue;seen.add(n);queue.push(...connections.get(n)!);}
 assert.equal(seen.size,names.size);
});
test('existing names and starting place are preserved and independent per campaign',()=>{
 const a=defaultAtlas('veyra station'),b=defaultAtlas('My starting base');
 assert.equal(a.locations.length,60);assert.equal(a.routes.length,74);
 assert.equal(b.locations.length,61);assert.equal(b.routes.length,75);assert.ok(b.locations.some(x=>x.name==='My starting base'));
 assert.ok(b.routes.some(x=>x.a==='My starting base'&&x.b==='Nexara'));
 a.locations[0].name='Changed';a.routes[0].hours=1000;
 assert.equal(atlasLocations[0].name,'Nexara');assert.equal(atlasRoutes[0].hours,4);
 assert.ok(atlasLocations.some(l=>l.name==='Veyra Station'&&l.kind==='station'));
});
