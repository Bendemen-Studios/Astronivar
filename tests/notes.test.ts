import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {getNoteProvider,noteLimits,ollamaURL,validPcmWav,transcribeAudio,summarizeTranscript,splitTranscript} from '../src/server/note-ai.js';
const env={NOTETAKER_PROVIDER:'ollama',OLLAMA_BASE_URL:'http://127.0.0.1:11434',OLLAMA_AUDIO_MODEL:'gemma4:e2b',OLLAMA_SUMMARY_MODEL:'gemma4:e2b'};
function wave(){
 const b=Buffer.alloc(64);b.write('RIFF',0);b.writeUInt32LE(56,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(20,40);return b;
}
test('Ollama off by default, cloud URLs and cloud model names rejected',async()=>{
 assert.equal(getNoteProvider({}),null);assert.equal(getNoteProvider(env),'ollama');
 assert.equal(ollamaURL('/api/generate',env),'http://127.0.0.1:11434/api/generate');
 assert.throws(()=>ollamaURL('/api/generate',{...env,OLLAMA_BASE_URL:'https://ollama.com'}));
 assert.throws(()=>ollamaURL('/api/generate',{...env,OLLAMA_BASE_URL:'http://user:pw@localhost'}));
 await assert.rejects(()=>transcribeAudio(wave(),'audio/wav','nl',fetch,{...env,OLLAMA_AUDIO_MODEL:'gemma4:cloud'}));
});
test('PCM WAV parser rejects arbitrary bytes and incorrect headers',()=>{
 assert.ok(validPcmWav(wave()));assert.ok(!validPcmWav(Buffer.alloc(100)));
 const b=wave();b.writeUInt32LE(44100,24);assert.ok(!validPcmWav(b));
});
test('transcription sends local multipart WAV request and parses text',async()=>{
 const stub:typeof fetch=async(url,init)=>{assert.equal(url,'http://127.0.0.1:11434/v1/audio/transcriptions');assert.equal(init?.redirect,'error');const form=init?.body as FormData;assert.equal(form.get('model'),'gemma4:e2b');assert.equal(form.get('language'),'nl');assert.equal((form.get('file') as File).type,'audio/wav');return new Response(JSON.stringify({text:'Een nieuwe missie.'}),{status:200});};
 assert.equal(await transcribeAudio(wave(),'audio/wav','nl',stub,env),'Een nieuwe missie.');
});
test('summary uses non-stream local generate, chunked context and rejects unfinished output',async()=>{
 let calls=0,quota=0;const stub:typeof fetch=async(url,init)=>{assert.equal(url,'http://127.0.0.1:11434/api/generate');const b=JSON.parse(String(init?.body));assert.equal(b.stream,false);assert.ok(b.system.includes('Dutch'));assert.ok(b.prompt.includes('data'));calls++;return new Response(JSON.stringify({done:true,done_reason:'stop',response:'Recap '+calls}),{status:200});};
 assert.equal(await summarizeTranscript('a'.repeat(10001),'nl',stub,env,async()=>{quota++;}),'Recap 2');assert.equal(calls,2);assert.equal(quota,1);
 assert.equal(splitTranscript('abcd',2).join(''),'abcd');
 await assert.rejects(()=>summarizeTranscript('hello','en',async()=>new Response(JSON.stringify({done:false,response:'partial'}),{status:200}),env));
});
test('failed or overloaded endpoints report a controlled error; limits bounded',async()=>{
 await assert.rejects(()=>transcribeAudio(wave(),'audio/wav','nl',async()=>new Response('',{status:429}),env),/busy/);
 assert.equal(noteLimits({NOTETAKER_RPD:'-5',NOTETAKER_RPM:'1000'}).perDay,120);
 assert.equal(noteLimits({NOTETAKER_RPD:'10',NOTETAKER_RPM:'2'}).perMinute,2);
});

import {redactNotes,consentStatus} from '../src/server/note-privacy.js';
test('note privacy removes known names and common personal identifiers while keeping story content',()=>{
 const result=redactNotes('Alice Example and ALICE explore Vesper. alice@example.com 06 12345678 https://example.com/a 192.168.1.1',['Alice Example','Alice']);
 assert.equal(result,'[participant] and [participant] explore Vesper. [email] [phone] [link] [address]');
 assert.equal(redactNotes('Aliceville and a d20 roll',['Alice']),'Aliceville and a d20 roll');
});
test('all unique connected players and GM must consent; withdrawal blocks recording',()=>{
 assert.deepEqual(consentStatus(['gm','p','p'],['gm']),{required:2,granted:1,ready:false});
 assert.equal(consentStatus(['gm','p'],['gm','p']).ready,true);
 assert.equal(consentStatus(['gm','p','new'],['gm','p']).ready,false);
});

import {readFileSync} from 'node:fs';
test('consent and retention tables use additive MariaDB schema; reports expire with notes',()=>{
 const sql=readFileSync('migrations/022_note_privacy.sql','utf8');
 for(const table of ['note_recording_consent','note_report_origin','note_recording_runs'])assert.match(sql,new RegExp('CREATE TABLE IF NOT EXISTS '+table));
 const retention=readFileSync('src/server/note-privacy.ts','utf8');
 assert.match(retention,/INTERVAL 1 YEAR/);assert.match(retention,/DELETE r FROM session_reports r JOIN note_report_origin/);
});
