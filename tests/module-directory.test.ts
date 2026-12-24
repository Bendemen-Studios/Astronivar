import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {ModuleDirectory} from '../src/client/module-directory.js';
import {moduleRegistry} from '../src/shared/model.js';

test('module directory has explicit availability rather than version comparisons',()=>{
 const available=moduleRegistry.filter(m=>m[3]==='available');
 const upcoming=moduleRegistry.filter(m=>m[3]==='upcoming');
 assert.equal(available.length,32);
 assert.equal(upcoming.length,3);
 assert.equal(available.length+upcoming.length,moduleRegistry.length);
 assert.ok(available.some(m=>m[0]==='characters'));
 assert.equal(available.filter(m=>m[0]==='intelligence').length,1);
 assert.ok(!available.some(m=>String(m[0])==='autonomy'));
 assert.deepEqual(upcoming.map(m=>m[0]),['backups','research','crafting']);
});
test('module directory groups each module once and only available modules can be opened',()=>{
 for(const lang of ['nl','en'] as const){
  const html=renderToStaticMarkup(createElement(ModuleDirectory,{lang,go:()=>{}}));
  const parts=html.split('<section');
  assert.equal(parts.length,3);
  assert.match(parts[1],lang==='nl'?/>Beschikbaar</:/>Available</);
  assert.match(parts[2],lang==='nl'?/>Binnenkort</:/>Upcoming</);
  assert.equal((parts[1].match(/<button\b/g)??[]).length,32);
  assert.doesNotMatch(parts[2],/<button\b/);
  assert.doesNotMatch(html,/>v\d+\.\d+/);
  for(const [,nl,en,status] of moduleRegistry){
   const label=(lang==='nl'?nl:en).replaceAll('&','&amp;');
   const expected=status==='available'?parts[1]:parts[2];
   assert.ok(expected.includes('<h3>'+label+'</h3>'),label);
   assert.equal(html.split('<h3>'+label+'</h3>').length,2,label);
  }
 }
});
