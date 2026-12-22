import {readFile,stat} from 'node:fs/promises';
import {resolve,isAbsolute} from 'node:path';
import {AssetError} from './asset-rules.js';
export const rulebookFiles={en:'Astronivar-Core-Rulebook-EN.pdf',nl:'Astronivar-Core-Regelboek-NL.pdf'} as const;
export type RulebookLanguage=keyof typeof rulebookFiles;
export function rulebookLanguage(value:unknown):RulebookLanguage{
 if(value!=='en'&&value!=='nl')throw new AssetError(404,'Rulebook not found');
 return value;
}
const MAX_BYTES=32*1024*1024;
function rulebookPath(lang:RulebookLanguage,dir=process.env.ASTRONIVAR_RULEBOOK_DIR||'/var/lib/astronivar/rulebooks'){
 if(!isAbsolute(dir))throw new AssetError(503,'Rulebook storage is not configured');
 const root=resolve(dir),publicRoot=resolve('dist/client');
 if(root===publicRoot||root.startsWith(publicRoot+'/'))throw new AssetError(503,'Rulebook storage must not be public');
 return resolve(root,rulebookFiles[rulebookLanguage(lang)]);
}
export async function readRulebook(lang:RulebookLanguage,dir?:string){
 const file=rulebookPath(lang,dir);
 try{
  const info=await stat(file);
  if(!info.isFile()||info.size<8||info.size>MAX_BYTES)throw Error('Invalid size');
  const bytes=await readFile(file);
  if(bytes.length>MAX_BYTES||bytes.subarray(0,5).toString()!=='%PDF-')throw Error('Invalid PDF');
  return bytes;
 }catch{throw new AssetError(503,'Rulebook is temporarily unavailable; contact Bendemen');}
}
export async function rulebookAvailability(){
 const values=await Promise.all((['en','nl'] as const).map(async lang=>{try{const info=await stat(rulebookPath(lang));return info.isFile()&&info.size>=8&&info.size<=MAX_BYTES;}catch{return false;}}));
 return {en:values[0],nl:values[1]};
}
