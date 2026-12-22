import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {mkdtemp,writeFile,readFile,readlink,chmod,rm,symlink,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pack,decryptBundle,install,names} from '../deploy/rulebooks.mjs';
import {readRulebook} from '../src/server/rulebooks.js';
const keyPair=()=>generateKeyPairSync('rsa',{modulusLength:3072,publicKeyEncoding:{type:'spki',format:'pem'},privateKeyEncoding:{type:'pkcs8',format:'pem'}});
test('public encrypted releases decrypt exactly, switch both books and preserve prior release on failure',async()=>{
 const root=await mkdtemp(join(tmpdir(),'astro-release-'));
 try{
  const {publicKey,privateKey}=keyPair(),keyFile=join(root,'private.pem'),pub=join(root,'public.pem'),bundleDir=join(root,'encrypted'),destination=join(root,'private-books');
  await writeFile(keyFile,privateKey,{mode:0o600});await writeFile(pub,publicKey);
  const en=join(root,'en.pdf'),nl=join(root,'nl.pdf'),a=Buffer.from('%PDF-1.4\nEnglish original\n%%EOF'),b=Buffer.from('%PDF-1.4\nDutch original\n%%EOF');
  await writeFile(en,a);await writeFile(nl,b);
  await pack({version:'core-1.0',inputs:{en,nl},publicKeyFile:pub,bundleDir});
  const first=await decryptBundle({privateKeyFile:keyFile,bundleDir});assert.deepEqual(first.files,{en:a,nl:b});
  assert.ok(!(await readFile(join(bundleDir,'en-0000.b64'),'utf8')).includes(a.toString('base64')));
  assert.equal((await install({privateKeyFile:keyFile,bundleDir,destination})).reusable,false);
  const old=await readlink(join(destination,'current'));
  assert.deepEqual(await readRulebook('en',destination),a);assert.deepEqual(await readRulebook('nl',destination),b);
  assert.equal((await install({privateKeyFile:keyFile,bundleDir,destination})).reusable,true);
  await writeFile(en,Buffer.from('%PDF-1.4\nEnglish revised\n%%EOF'));await writeFile(nl,Buffer.from('%PDF-1.4\nDutch revised\n%%EOF'));
  await pack({version:'core-1.1',inputs:{en,nl},publicKeyFile:pub,bundleDir});
  const chunk=join(bundleDir,'nl-0000.b64'),good=await readFile(chunk,'utf8');
  await writeFile(chunk,(good[0]==='A'?'B':'A')+good.slice(1));
  await assert.rejects(install({privateKeyFile:keyFile,bundleDir,destination}));
  assert.equal(await readlink(join(destination,'current')),old);assert.deepEqual(await readRulebook('en',destination),a);
  await writeFile(chunk,good);
  const wrong=join(root,'wrong.pem');await writeFile(wrong,keyPair().privateKey,{mode:0o600});
  await assert.rejects(install({privateKeyFile:wrong,bundleDir,destination}),/does not match/);
  assert.equal(await readlink(join(destination,'current')),old);assert.deepEqual(await readRulebook('nl',destination),b);
  await chmod(keyFile,0o644);await assert.rejects(install({privateKeyFile:keyFile,bundleDir,destination}),/chmod 600/);await chmod(keyFile,0o600);
  await assert.rejects(install({privateKeyFile:keyFile,bundleDir,destination:resolve('dist/client/rulebooks')}),/public webroot/);
  assert.equal((await install({privateKeyFile:keyFile,bundleDir,destination})).version,'core-1.1');
  assert.notEqual(await readlink(join(destination,'current')),old);
  assert.deepEqual(await readRulebook('en',destination),await readFile(en));assert.deepEqual(await readRulebook('nl',destination),await readFile(nl));
  assert.deepEqual(await readFile(join(destination,old,names.en)),a);
  // A malformed or broken release pointer must never expose an old file or arbitrary path.
  await rm(join(destination,'current'));await symlink('/tmp/does-not-exist',join(destination,'current'));
  await assert.rejects(readRulebook('en',destination),{status:503});
 }finally{await rm(root,{force:true,recursive:true});}
});
