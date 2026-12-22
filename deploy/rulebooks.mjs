// Public releases contain ONLY AES-GCM ciphertext and the RSA public key. The private key never belongs in Git.
import {createPublicKey,createPrivateKey,publicEncrypt,privateDecrypt,randomBytes,createCipheriv,createDecipheriv,createHash,constants} from 'node:crypto';
import {readFile,writeFile,mkdir,mkdtemp,rename,symlink,rm,chmod,chown,lstat,stat,realpath,readdir} from 'node:fs/promises';
import {resolve,dirname,join,isAbsolute,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const names={en:'Astronivar-Core-Rulebook-EN.pdf',nl:'Astronivar-Core-Regelboek-NL.pdf'};
const languages=Object.keys(names);
const maxBytes=32*1024*1024,chunkSize=24000;
const sha=data=>createHash('sha256').update(data).digest('hex');
const fingerprint=key=>sha(createPublicKey(key).export({format:'der',type:'spki'}));
const algorithm='RSA-OAEP-SHA256+AES-256-GCM';
const oaep={padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'};
const aad=(version,lang)=>Buffer.from('astronivar-core-rulebook:v1:'+version+':'+lang);
function pdf(bytes){if(bytes.length<8||bytes.length>maxBytes||bytes.subarray(0,5).toString()!=='%PDF-')throw Error('Invalid rulebook PDF');return bytes;}
function validVersion(value){if(typeof value!=='string'||!/^[-a-zA-Z0-9.]{1,64}$/.test(value))throw Error('Invalid rulebook release');return value;}
function b64(value,size){if(typeof value!=='string'||! /^[A-Za-z0-9+/]+={0,2}$/.test(value))throw Error('Invalid encrypted data');const b=Buffer.from(value,'base64');if(b.length!==size||b.toString('base64')!==value)throw Error('Invalid encrypted data length');return b;}
function keyBits(key){if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails?.modulusLength!==3072)throw Error('Rulebook key must be RSA 3072-bit');return key;}
const chunkName=(lang,i)=>lang+'-'+String(i).padStart(4,'0')+'.b64';
export async function pack({version,inputs,publicKeyFile,bundleDir}){
 validVersion(version);const pub=keyBits(createPublicKey(await readFile(publicKeyFile)));
 const manifest={format:1,algorithm,version,keyFingerprint:sha(pub.export({format:'der',type:'spki'})),files:{}};
 const chunks={};
 for(const lang of languages){
  const bytes=pdf(await readFile(inputs[lang])),key=randomBytes(32),nonce=randomBytes(12);
  const c=createCipheriv('aes-256-gcm',key,nonce,{authTagLength:16});c.setAAD(aad(version,lang));
  const cipher=Buffer.concat([c.update(bytes),c.final()]),encoded=cipher.toString('base64'),parts=Math.ceil(encoded.length/chunkSize);
  manifest.files[lang]={bytes:bytes.length,parts,nonce:nonce.toString('base64'),tag:c.getAuthTag().toString('base64'),wrappedKey:publicEncrypt({key:pub,...oaep},key).toString('base64')};
  key.fill(0);
  for(let i=0;i<parts;i++)chunks[chunkName(lang,i)]=encoded.slice(i*chunkSize,(i+1)*chunkSize)+'\n';
 }
 await mkdir(bundleDir,{recursive:true});
 // Only remove old known encrypted chunk files, never arbitrary contents.
 for(const f of await readdir(bundleDir))if(/^(en|nl)-\d{4}\.b64$/.test(f))await rm(join(bundleDir,f));
 for(const [name,value] of Object.entries(chunks))await writeFile(join(bundleDir,name),value,{mode:0o644});
 await writeFile(join(bundleDir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o644});
 return manifest;
}
export async function decryptBundle({privateKeyFile,bundleDir}){
 const keyInfo=await lstat(privateKeyFile);
 if(!keyInfo.isFile()||(keyInfo.mode&0o077)!==0)throw Error('Private key must be a regular file readable only by its owner (chmod 600)');
 const privateKey=keyBits(createPrivateKey(await readFile(privateKeyFile)));
 const raw=await readFile(join(bundleDir,'manifest.json'),'utf8'),manifest=JSON.parse(raw);
 if(manifest.format!==1||manifest.algorithm!==algorithm||manifest.keyFingerprint!==fingerprint(privateKey))throw Error('Rulebook package or recipient key does not match');
 const version=validVersion(manifest.version),files={};
 for(const lang of languages){
  const f=manifest.files?.[lang];
  if(!f||!Number.isSafeInteger(f.bytes)||f.bytes<8||f.bytes>maxBytes||f.parts!==Math.ceil(Math.ceil(f.bytes/3)*4/chunkSize))throw Error('Invalid encrypted rulebook manifest');
  const chunks=[];
  for(let i=0;i<f.parts;i++){const value=(await readFile(join(bundleDir,chunkName(lang,i)),'utf8')).trim();if(value.length>chunkSize||!value.length)throw Error('Invalid encrypted chunk');chunks.push(value);}
  const cipher=b64(chunks.join(''),f.bytes);
  const contentKey=privateDecrypt({key:privateKey,...oaep},b64(f.wrappedKey,384));
  try{
   if(contentKey.length!==32)throw Error('Invalid content key');
   const d=createDecipheriv('aes-256-gcm',contentKey,b64(f.nonce,12),{authTagLength:16});d.setAAD(aad(version,lang));d.setAuthTag(b64(f.tag,16));
   files[lang]=pdf(Buffer.concat([d.update(cipher),d.final()]));
  }finally{contentKey.fill(0);}
 }
 return {version,files,digest:sha(raw).slice(0,16)};
}
function outsideWebroot(dir){
 const webroot=resolve(project,'dist/client'),rel=relative(webroot,dir);
 if(!rel||(rel!=='..'&&!rel.startsWith('../')&&!isAbsolute(rel)))throw Error('Rulebook directory must not be in the public webroot');
}
export async function install({privateKeyFile,bundleDir,destination}){
 if(!isAbsolute(destination)||!isAbsolute(privateKeyFile))throw Error('Rulebook directory and private key paths must be absolute');
 outsideWebroot(resolve(destination));
 const {version,files,digest}=await decryptBundle({privateKeyFile,bundleDir}); // authenticate both before touching installed books
 await mkdir(destination,{recursive:true,mode:0o750});const root=await realpath(destination);outsideWebroot(root);
 const versions=join(root,'versions');await mkdir(versions,{mode:0o750,recursive:true});
 const info=await lstat(versions);if(!info.isDirectory()||info.isSymbolicLink())throw Error('Invalid rulebook versions directory');
 const rootInfo=await stat(root);
 if(process.getuid?.()===0)await chown(versions,rootInfo.uid,rootInfo.gid);
 await chmod(versions,0o750);
 const release=join(versions,version+'-'+digest);
 let reusable=false;
 try{const dirInfo=await lstat(release);if(!dirInfo.isDirectory()||dirInfo.isSymbolicLink())throw Error('Invalid existing release directory');reusable=(await Promise.all(languages.map(async lang=>{const f=join(release,names[lang]);const info=await lstat(f);return info.isFile()&&!info.isSymbolicLink()&&(await readFile(f)).equals(files[lang]);}))).every(Boolean);if(!reusable)throw Error('Existing rulebook release was modified; preserve it and contact the administrator');}
 catch(e){if(e.code!=='ENOENT')throw e;}
 let staging;
 if(!reusable){
  staging=await mkdtemp(join(versions,'.stage-'));
  try{
   for(const lang of languages){const f=join(staging,names[lang]);await writeFile(f,files[lang],{mode:0o640,flag:'wx'});if(process.getuid?.()===0)await chown(f,rootInfo.uid,rootInfo.gid);}
   if(process.getuid?.()===0)await chown(staging,rootInfo.uid,rootInfo.gid);
   await chmod(staging,0o750);
   await rename(staging,release);staging=null;
  }finally{if(staging)await rm(staging,{recursive:true,force:true});}
 }
 // Single atomic pointer change switches both languages together. Manual files remain intact.
 const current=join(root,'current'),temp=join(root,'.current-'+randomBytes(8).toString('hex'));
 try{
  try{const existing=await lstat(current);if(!existing.isSymbolicLink())throw Error('Rulebook current must be a symbolic link');}catch(e){if(e.code!=='ENOENT')throw e;}
  await symlink(relative(root,release),temp,'dir');await rename(temp,current);
 }finally{await rm(temp,{force:true});}
 return {version,reusable};
}
async function main(){
 const [command,...args]=process.argv.slice(2);
 const bundleDir=resolve(project,'deploy/rulebooks/encrypted');
 if(command==='pack'){
  const [version,en,nl]=args;if(!version||!en||!nl)throw Error('Usage: node deploy/rulebooks.mjs pack RELEASE EN.pdf NL.pdf');
  await pack({version,inputs:{en,nl},publicKeyFile:join(project,'deploy/rulebooks/public.pem'),bundleDir});console.log('Encrypted rulebook package created: '+version);return;
 }
 if(command==='install'){
  const privateKeyFile=process.env.ASTRONIVAR_RULEBOOK_KEY_FILE||'/etc/astronivar/rulebooks-private.pem';
  const destination=process.env.ASTRONIVAR_RULEBOOK_DIR||'/var/lib/astronivar/rulebooks';
  try{await lstat(privateKeyFile);}catch(e){if(e.code==='ENOENT'){console.warn('Rulebook update skipped: install the private rulebook key first. Existing PDFs were not changed.');return;}throw e;}
  const result=await install({privateKeyFile,bundleDir,destination});console.log('Rulebooks '+result.version+(result.reusable?' already installed; verified.':' installed successfully.'));return;
 }
 throw Error('Expected pack or install');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error('Rulebook update failed: '+(e instanceof Error?e.message:'Unknown error'));process.exitCode=1;});
