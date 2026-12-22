import {readFile,stat,lstat,realpath} from 'node:fs/promises';
import {resolve,isAbsolute,relative,sep} from 'node:path';
import {AssetError} from './asset-rules.js';
export const rulebookFiles={en:'Astronivar-Core-Rulebook-EN.pdf',nl:'Astronivar-Core-Regelboek-NL.pdf'} as const;
export type RulebookLanguage=keyof typeof rulebookFiles;
export function rulebookLanguage(value:unknown):RulebookLanguage{
 if(value!=='en'&&value!=='nl')throw new AssetError(404,'Rulebook not found');
 return value;
}
const MAX_BYTES=32*1024*1024;
function inside(parent:string,child:string){
 const rel=relative(parent,child);return rel===''||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep));
}
async function rulebookPath(lang:RulebookLanguage,dir=process.env.ASTRONIVAR_RULEBOOK_DIR||'/var/lib/astronivar/rulebooks'){
 if(!isAbsolute(dir))throw new AssetError(503,'Rulebook storage is not configured');
 const root=await realpath(dir).catch(()=>resolve(dir)),publicRoot=await realpath(resolve('dist/client')).catch(()=>resolve('dist/client'));
 if(inside(publicRoot,root))throw new AssetError(503,'Rulebook storage must not be public');
 let base=root;
 const pointer=resolve(root,'current');
 let pointerInfo;
 try{pointerInfo=await lstat(pointer);}catch(e:any){if(e.code!=='ENOENT')throw new AssetError(503,'Rulebook release unavailable');}
 if(pointerInfo){
  try{
   if(!pointerInfo.isSymbolicLink())throw Error('Invalid rulebook release pointer');
   base=await realpath(pointer);
   if(!inside(resolve(root,'versions'),base)||inside(publicRoot,base))throw Error('Invalid rulebook release path');
  }catch{throw new AssetError(503,'Rulebook release unavailable');}
 }
 const file=resolve(base,rulebookFiles[rulebookLanguage(lang)]);
 // Never serve arbitrary symbolic links in place of a managed rulebook.
 try{if(!(await lstat(file)).isFile())throw Error('Invalid rulebook file');}catch{throw new AssetError(503,'Rulebook is temporarily unavailable; contact Bendemen');}
 return file;
}
export async function readRulebook(lang:RulebookLanguage,dir?:string){
 const file=await rulebookPath(lang,dir);
 try{
  const info=await stat(file);
  if(!info.isFile()||info.size<8||info.size>MAX_BYTES)throw Error('Invalid size');
  const bytes=await readFile(file);
  if(bytes.length>MAX_BYTES||bytes.subarray(0,5).toString()!=='%PDF-')throw Error('Invalid PDF');
  return bytes;
 }catch{throw new AssetError(503,'Rulebook is temporarily unavailable; contact Bendemen');}
}
export async function rulebookAvailability(){
 const values=await Promise.all((['en','nl'] as const).map(async lang=>{try{const info=await stat(await rulebookPath(lang));return info.isFile()&&info.size>=8&&info.size<=MAX_BYTES;}catch{return false;}}));
 return {en:values[0],nl:values[1]};
}
