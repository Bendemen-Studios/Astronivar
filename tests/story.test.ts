import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {battleAction,storySchema,tokenSchema,encounterSchema,importSchema,catalogKey,freeCell,moveDistance,advanceTurn,projectEncounter,publicStory} from '../src/server/story-rules.js';
import {newStory,newToken,type BattleState,type BattleToken,type Encounter} from '../src/shared/story.js';
import {parseCatalog} from '../src/shared/catalog-import.js';
const ids=['33bc980a-3b69-4aeb-b4a9-8c57bb5d86cb','33bc980a-3b69-4aeb-b4a9-8c57bb5d86cc','33bc980a-3b69-4aeb-b4a9-8c57bb5d86cd'];
const token=(i:number,patch:Partial<BattleToken>={}):BattleToken=>({...newToken(),name:'Token '+i,id:ids[i],...patch});
const battle=():BattleState=>({name:'Test',width:5,height:5,round:1,turnId:null,movesLeft:0,tokens:[],blocked:[],actions:[]});
test('story validation bounds reputation, objectives and fields',()=>{
 const base={...newStory(),name:'Faction'};
 assert.ok(storySchema.safeParse(base).success);
 assert.ok(!storySchema.safeParse({...base,reputation:101}).success);
 assert.ok(!storySchema.safeParse({...base,objectives:[{text:'',done:false}]}).success);
 assert.ok(!storySchema.safeParse({...base,unknown:true}).success);
});
test('token and grid validation reject invalid health, coordinates and actions',()=>{
 assert.ok(tokenSchema.safeParse({...newToken(),name:'Test'}).success);
 assert.ok(!tokenSchema.safeParse({...newToken(),name:'Test',hp:11}).success);
 assert.ok(!encounterSchema.safeParse({name:'Test',width:31,height:5}).success);
 assert.ok(!battleAction.safeParse({action:'move',revision:1,id:ids[0],to:{x:-1,y:0}}).success);
 assert.ok(!battleAction.safeParse({action:'declare',revision:1,id:ids[0],text:' '}).success);
});
test('pathfinding respects walls, occupied cells, bounds and reachability',()=>{
 const s=battle(),a=token(0,{x:0,y:0}),b=token(1,{x:2,y:0});s.tokens=[a,b];s.blocked=[{x:1,y:0}];
 assert.equal(moveDistance(s,a,{x:2,y:0}),null);assert.equal(moveDistance(s,a,{x:2,y:1}),3);assert.equal(moveDistance(s,a,{x:-1,y:0}),null);
 s.blocked.push({x:0,y:1});assert.equal(moveDistance(s,a,{x:2,y:1}),null);
 assert.ok(!freeCell(s,{x:1,y:0}));
});
test('initiative is deterministic, skips defeated tokens and advances rounds',()=>{
 const s=battle();s.tokens=[token(0,{initiative:1,move:2}),token(1,{initiative:8,move:5}),token(2,{initiative:3,hp:0})];
 advanceTurn(s);assert.equal(s.turnId,ids[1]);assert.equal(s.movesLeft,5);advanceTurn(s);assert.equal(s.turnId,ids[0]);assert.equal(s.round,1);
 s.tokens[0].hp=0;advanceTurn(s);assert.equal(s.turnId,ids[1]);assert.equal(s.round,2);s.tokens[1].hp=0;advanceTurn(s);assert.equal(s.turnId,null);
});
test('public table removes hidden actors, linked IDs, private declarations and GM notes',()=>{
 const e:Encounter={...battle(),id:ids[0],revision:1,startedAt:'2026-01-01',tokens:[token(0,{characterId:ids[2]}),token(1,{hidden:true})],turnId:ids[1],movesLeft:4,actions:[{id:'secret',tokenId:ids[1],name:'Hidden',text:'GM secret',round:1,hidden:true}]};
 const table=projectEncounter(e,false,new Set([ids[2]]),true);
 assert.equal(table.tokens.length,1);assert.equal(table.tokens[0].characterId,null);assert.equal(table.tokens[0].canControl,false);assert.equal(table.actions.length,0);assert.equal(table.turnId,null);assert.equal(table.movesLeft,0);
 const player=projectEncounter(e,false,new Set([ids[2]]));assert.equal(player.tokens[0].canControl,true);
 assert.equal(publicStory({...newStory(),id:'x',kind:'missions',revision:1,updatedAt:'',gmNotes:'private'}).gmNotes,'');
});
test('catalog import validates protocol, duplicate identity and batch size',()=>{
 const item={kind:'item',name:'Comlink',category:'Equipment',model:'',source:'https://example.test/a'};
 assert.ok(importSchema.safeParse({entries:[item]}).success);
 assert.ok(!importSchema.safeParse({entries:[{...item,source:'javascript:alert(1)'}]}).success);
 assert.ok(!importSchema.safeParse({entries:[{...item,source:'https://x:y@example.test'}]}).success);
 assert.ok(!importSchema.safeParse({entries:Array(101).fill(item)}).success);
 assert.equal(catalogKey(item),catalogKey({...item,name:' COMLINK '}));assert.notEqual(catalogKey(item),catalogKey({...item,model:'v2'}));
});
test('CSV supports quoted commas and escaped quotes; malformed imports fail',()=>{
 const data=parseCatalog('kind,name,category,model,source\r\nitem,"Tool, ""A""",Equipment,,https://example.test/a');
 assert.deepEqual(data,[{kind:'item',name:'Tool, "A"',category:'Equipment',model:'',source:'https://example.test/a'}]);
 assert.deepEqual(parseCatalog('[{"kind":"item","name":"A","category":"Equipment"}]'),[{kind:'item',name:'A',category:'Equipment'}]);
 assert.throws(()=>parseCatalog('kind,name,category,model,source\nitem,"bad'));
 assert.throws(()=>parseCatalog('bad,name\nitem,A'));
});
