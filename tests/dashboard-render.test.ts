import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

const source=ts.createSourceFile('main.tsx',readFileSync(new URL('../src/client/main.tsx',import.meta.url),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const panels=new Map<string,string[]>();
function visit(node:ts.Node){
 if(ts.isJsxSelfClosingElement(node)){
  const name=node.tagName.getText(source);
  const key=node.attributes.properties.find(p=>ts.isJsxAttribute(p)&&p.name.getText(source)==='key');
  if(key&&ts.isJsxAttribute(key)&&/^[A-Z]/.test(name)){
   const value=key.initializer?.getText(source)??'';
   panels.set(name,[...(panels.get(name)??[]),value]);
  }
 }
 ts.forEachChild(node,visit);
}
visit(source);
test('campaign dashboard panel keys are unique and scoped to their component',()=>{
 const keys=new Set<string>();
 for(const [name,values] of panels)for(const value of values){
  assert.ok(value.startsWith("{'"+name+":'"),name+' must have a component-specific key');
  assert.ok(!keys.has(value),'Duplicate panel key: '+value);keys.add(value);
 }
 assert.ok(panels.size>=25,'Expected campaign panels to be inspected');
});
test('AI Game Master is rendered exactly once as a shared adjunct to the story pages',()=>{
 assert.equal(panels.get('AiGm')?.length,1);
 assert.equal(panels.get('Autonomy')?.length,1);
 assert.equal(panels.get('IntelligentUniverse')?.length,1);
 assert.notEqual(panels.get('AiGm')?.[0],panels.get('Autonomy')?.[0]);
 assert.notEqual(panels.get('AiGm')?.[0],panels.get('IntelligentUniverse')?.[0]);
});

test('Intelligent Galaxy has a single menu entry and preserves access to all three views',()=>{
 const text=source.getFullText();
 assert.match(text,/keys:\['intelligence','npcs','factions'/);
 assert.doesNotMatch(text,/\['autonomy','✦'/);
 assert.match(text,/if\(p==='autonomy'\)\{setGalaxyView\('simulation'\);p='intelligence';\}/);
 for(const view of ['story','simulation','gm'])assert.ok(text.includes("galaxyView==='"+view+"'"));
 assert.ok(text.includes("||page==='live')"));
});
