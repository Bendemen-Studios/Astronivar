import test from 'node:test';
import assert from 'node:assert/strict';
import {voiceLanguage,voiceEnabled,checkTurnLimit,GM_AUDIO_MAX,gmTranscribe} from '../src/server/ai-gm-voice.js';
test('language uses English default and configured Dutch',()=>{
 assert.equal(voiceLanguage(undefined),'en');assert.equal(voiceLanguage('nl'),'nl');assert.equal(voiceLanguage('other'),'en');
 assert.equal(voiceEnabled('nl',{AI_GM_PIPER_BIN:'/bin/piper',AI_GM_PIPER_EN_MODEL:'en.onnx'}),false);
 assert.equal(voiceEnabled('en',{AI_GM_PIPER_BIN:'/bin/piper',AI_GM_PIPER_EN_MODEL:'en.onnx'}),true);
});
test('turn cooldown and one pending generation; no daily cap',()=>{
 const now=1000000;checkTurnLimit(undefined,now);
 assert.throws(()=>checkTurnLimit({created_ms:now-9999,narration:'done'},now));
 assert.throws(()=>checkTurnLimit({created_ms:now-119999,narration:null},now));
 checkTurnLimit({created_ms:now-10000,narration:'done'},now);
 checkTurnLimit({created_ms:now-120000,narration:null},now);
});
test('invalid voice audio is rejected before inference',async()=>{
 await assert.rejects(gmTranscribe(Buffer.alloc(44),'nl'));
 await assert.rejects(gmTranscribe(Buffer.alloc(GM_AUDIO_MAX+1),'en'));
});
