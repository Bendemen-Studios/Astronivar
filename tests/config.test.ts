import {test} from 'node:test';
import assert from 'node:assert/strict';
import {passwordMinimum,bootstrapErrors} from '../src/server/security.js';
import {aiDiagnostics} from '../src/server/diagnostics.js';
import {fallback} from '../src/server/cycle-rules.js';
test('password minimum defaults to 12 and supports explicit 6',()=>{
 assert.equal(passwordMinimum({}),12);assert.equal(passwordMinimum({PASSWORD_MIN_LENGTH:'6'}),6);
 for(const n of ['5','129','NaN','6.5',''])assert.throws(()=>passwordMinimum({PASSWORD_MIN_LENGTH:n}));
 assert.deepEqual(bootstrapErrors({ADMIN_EMAIL:'admin@example.org',ADMIN_PASSWORD:'abc123',PASSWORD_MIN_LENGTH:'6'}),[]);
 assert.equal(bootstrapErrors({ADMIN_EMAIL:'invalid',ADMIN_PASSWORD:'abc123'}).length,2);
});
test('new fallback scenarios are English',()=>{assert.match(fallback(1,'Station',50).title,/A freighter/);assert.match(fallback(1,'Station',50).story,/Which approach/);});
test('Ollama diagnostics handles installed, unavailable, and disabled models',async()=>{
 const env={NOTETAKER_PROVIDER:'ollama',OLLAMA_BASE_URL:'http://127.0.0.1:11434',OLLAMA_STORY_MODEL:'missing'};
 const ok=await aiDiagnostics(env,async()=>Response.json({models:[{name:'gemma4:e2b'}]}));
 assert.equal(ok.reachable,true);assert.deepEqual(ok.models.map(x=>x.installed),[true,true,false]);
 assert.equal((await aiDiagnostics(env,async()=>new Response(null,{status:503}))).reachable,false);
 assert.equal((await aiDiagnostics({})).configured,false);
});
