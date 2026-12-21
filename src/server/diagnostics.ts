import {getNoteProvider,ollamaURL} from './note-ai.js';

export async function aiDiagnostics(env:NodeJS.ProcessEnv=process.env,fetcher:typeof fetch=fetch){
 const names={audio:env.OLLAMA_AUDIO_MODEL||'gemma4:e2b',summary:env.OLLAMA_SUMMARY_MODEL||'gemma4:e2b',story:env.OLLAMA_STORY_MODEL||env.OLLAMA_SUMMARY_MODEL||'gemma4:e2b'};
 const configured=getNoteProvider(env)==='ollama';
 if(!configured)return {configured,reachable:false,models:[]};
 try {
  const response=await fetcher(ollamaURL('/api/tags',env),{signal:AbortSignal.timeout(5000),redirect:'error'});
  if(!response.ok)throw Error();
  const data=await response.json();
  if(!Array.isArray(data.models))throw Error();
  const installed=new Set(data.models.map((m:{name?:string;model?:string})=>m.name||m.model));
  return {configured,reachable:true,models:Object.entries(names).map(([purpose,name])=>({purpose,installed:installed.has(name)||(!name.includes(':')&&installed.has(name+':latest'))}))};
 }catch{return {configured,reachable:false,models:[]};}
}
