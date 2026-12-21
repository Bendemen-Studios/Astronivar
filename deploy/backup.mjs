import dotenv from 'dotenv';
import {mkdir,mkdtemp,open,rm,rename,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
process.chdir(resolve(dirname(fileURLToPath(import.meta.url)),'..'));
dotenv.config();
process.umask(0o077);
const env=process.env;
const dir=resolve(env.BACKUP_DIR||'backups');
const tmp=await mkdtemp(resolve(tmpdir(),'lg-backup-'));
const stamp=new Date().toISOString().replace(/[:.]/g,'-');
const target=resolve(dir,'living-galaxy-'+stamp+'.sql');
const partial=target+'.partial';
const quote=(s)=>'"'+s.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\n/g,'\\n').replace(/\r/g,'\\r')+'"';
try{
 if(!env.DB_PASSWORD)throw Error('DB_PASSWORD is missing');
 const name=env.DB_NAME||'living_galaxy';
 if(!/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/.test(name))throw Error('Invalid DB_NAME');
 const cfg=resolve(tmp,'client.cnf');
 await writeFile(cfg,'[client]\n'+Object.entries({host:env.DB_HOST||'127.0.0.1',port:env.DB_PORT||'3306',user:env.DB_USER||'living_galaxy',password:env.DB_PASSWORD}).map(([k,v])=>k+'='+quote(v)).join('\n')+'\n',{mode:0o600});
 await mkdir(dir,{recursive:true,mode:0o700});
 const fd=await open(partial,'wx',0o600);
 try{await new Promise((ok,fail)=>{
   const child=spawn('mariadb-dump',['--defaults-extra-file='+cfg,'--single-transaction','--quick','--',name],{stdio:['ignore',fd.fd,'inherit']});
   child.once('error',fail);child.once('close',code=>code===0?ok():fail(Error('mariadb-dump failed: '+code)));
 });}finally{await fd.close();}
 await rename(partial,target);
 console.log('Backup written: '+target);
}catch(e){await rm(partial,{force:true});console.error(e.message);process.exitCode=1;}
finally{await rm(tmp,{recursive:true,force:true});}
