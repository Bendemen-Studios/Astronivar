import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {readRulebook,rulebookLanguage,rulebookFiles} from '../src/server/rulebooks.js';
test('only the two fixed language routes are allowed',()=>{assert.equal(rulebookLanguage('en'),'en');assert.equal(rulebookLanguage('nl'),'nl');for(const input of ['../.env','EN','en.pdf','/etc/passwd',null])assert.throws(()=>rulebookLanguage(input),{status:404});});
test('private PDF storage: correct PDF bytes, missing files, bad files and public webroot',async()=>{const dir=await mkdtemp(join(tmpdir(),'astro-rulebooks-'));try{const pdf=Buffer.from('%PDF-1.4\n%%EOF');await writeFile(join(dir,rulebookFiles.en),pdf);assert.deepEqual(await readRulebook('en',dir),pdf);await assert.rejects(readRulebook('nl',dir),{status:503});await writeFile(join(dir,rulebookFiles.nl),'not a pdf');await assert.rejects(readRulebook('nl',dir),{status:503});await assert.rejects(readRulebook('en','relative'),{status:503});await assert.rejects(readRulebook('en',resolve('dist/client')),{status:503});}finally{await rm(dir,{recursive:true,force:true});}});
