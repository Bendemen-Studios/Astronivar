import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {AssetError} from './asset-rules.js';
import {transcribeAudio,validPcmWav} from './note-ai.js';
export type VoiceLanguage='nl'|'en';
export const voiceLanguage=(value:unknown):VoiceLanguage=>value==='nl'?'nl':'en';
export const GM_AUDIO_MAX=44+32000*30;
export const voiceModel=(lang:VoiceLanguage,env=process.env)=>env[lang==='nl'?'AI_GM_PIPER_NL_MODEL':'AI_GM_PIPER_EN_MODEL'];
export const voiceEnabled=(lang:VoiceLanguage,env=process.env)=>!!(env.AI_GM_PIPER_BIN&&voiceModel(lang,env));
export function checkTurnLimit(last:{created_ms:unknown;narration:unknown}|undefined,now:number){
 if(last&&((last.narration===null&&now-Number(last.created_ms)<120000)||now-Number(last.created_ms)<10000))throw new AssetError(429,'AI GM is busy; wait for the current turn');
}
let active=0;
async function limited<T>(work:()=>Promise<T>):Promise<T>{
 if(active>=2)throw new AssetError(429,'Voice service is busy; try again shortly');
 active++;try{return await work();}finally{active--;}
}
export async function gmTranscribe(bytes:Buffer,lang:VoiceLanguage){
 if(bytes.length>GM_AUDIO_MAX||!validPcmWav(bytes))throw new AssetError(415,'Expected up to 30 seconds of 16 kHz mono PCM WAV');
 return limited(async()=>{
  const text=process.env.AI_GM_WHISPER_MODEL&&process.env.AI_GM_WHISPER_PYTHON
   ?await localWhisper(bytes,lang):await transcribeAudio(bytes,'audio/wav',lang);
  return text==='[no speech]'?'':text.slice(0,1000);
 });
}
async function localWhisper(bytes:Buffer,lang:VoiceLanguage):Promise<string>{
 try{return await new Promise<string>((resolve,reject)=>{
  const child=spawn(process.env.AI_GM_WHISPER_PYTHON!,['deploy/ai-gm-transcribe.py',process.env.AI_GM_WHISPER_MODEL!,lang],{stdio:['pipe','pipe','ignore'],timeout:90000,killSignal:'SIGKILL'});
  let result='';child.stdout.setEncoding('utf8');child.stdout.on('data',chunk=>{result+=chunk;if(result.length>16000){child.kill('SIGKILL');reject(Error('Transcript too large'));}});
  child.on('error',reject);child.on('close',code=>{try{if(code!==0)throw Error('Whisper failed');const data=JSON.parse(result);if(typeof data.text!=='string')throw Error('Invalid transcript');resolve(data.text.trim());}catch(e){reject(e);}});
  child.stdin.on('error',()=>{});child.stdin.end(bytes);
 });}catch{throw new AssetError(502,'Local Whisper transcription failed');}
}
const cache=new Map<string,Buffer>(),pending=new Map<string,Promise<Buffer>>();
export async function gmSpeech(id:string,text:string,lang:VoiceLanguage):Promise<Buffer>{
 if(!voiceEnabled(lang))throw new AssetError(503,'Local AI voice is not configured');
 const key=id+':'+lang+':'+text;
 const cached=cache.get(key);if(cached)return cached;
 const existing=pending.get(key);if(existing)return existing;
 const task=limited(async()=>{
  const dir=await mkdtemp(join(tmpdir(),'astronivar-tts-')),file=join(dir,'speech.wav');
  try{
   await new Promise<void>((resolve,reject)=>{
    const child=spawn(process.env.AI_GM_PIPER_BIN!,['--model',voiceModel(lang)!,'--output_file',file],{stdio:['pipe','ignore','ignore'],timeout:45000,killSignal:'SIGKILL'});
    child.on('error',reject);child.on('close',code=>code===0?resolve():reject(new Error('Piper failed')));
    child.stdin.on('error',()=>{});child.stdin.end(text+'\n');
   });
   const wav=await readFile(file);if(wav.length<44||wav.length>12*1024*1024||wav.toString('ascii',0,4)!=='RIFF')throw Error('Invalid audio');
   if(cache.size>=8)cache.delete(cache.keys().next().value!);cache.set(key,wav);return wav;
  }catch{throw new AssetError(502,'Local voice generation failed');}finally{await rm(dir,{recursive:true,force:true});}
 });
 pending.set(key,task);try{return await task;}finally{pending.delete(key);}
}
