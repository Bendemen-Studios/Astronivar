import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {accessSync,constants} from 'node:fs';
import {pool} from './db.js';
import type {PoolConnection} from 'mariadb';
const emailOk=(s:string)=>/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(s)&&s.length<=254;
export function mailReady(env=process.env){try{if(!emailOk(env.LEGAL_MAIL_FROM||'')||!env.LEGAL_SENDMAIL_PATH?.startsWith('/'))return false;accessSync(env.LEGAL_SENDMAIL_PATH,constants.X_OK);return true;}catch{return false;}}
export async function enqueueMail(db:PoolConnection|typeof pool,dedupe:string,to:string,subject:string,body:string){
 if(!emailOk(to)||/[\r\n]/.test(subject))throw Error('Invalid mail headers');
 await db.query('INSERT IGNORE INTO legal_mail_outbox(id,dedupe_key,recipient,subject,body,next_ms) VALUES(?,?,?,?,?,?)',[randomUUID(),dedupe,to,subject,body,Date.now()]);
}
function deliver(to:string,subject:string,body:string){
 return new Promise<void>((resolve,reject)=>{
  const from=process.env.LEGAL_MAIL_FROM!,cmd=process.env.LEGAL_SENDMAIL_PATH!;
  if(!emailOk(to)||!emailOk(from)||/[\r\n]/.test(subject))return reject(Error('Invalid mail headers'));
  const child=spawn(cmd,['-t','-i'],{stdio:['pipe','ignore','ignore']});
  const timer=setTimeout(()=>{child.kill();reject(Error('Mail timeout'));},15000);
  child.on('error',e=>{clearTimeout(timer);reject(e);});child.stdin.on('error',reject);child.on('close',code=>{clearTimeout(timer);code===0?resolve():reject(Error('Mail transport failed'));});
  child.stdin.end('From: '+from+'\r\nTo: '+to+'\r\nSubject: '+subject+'\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n'+body);
 });
}
export function startLegalMail(){
 let busy=false;const tick=async()=>{if(busy||!mailReady())return;busy=true;try{
 const rows=await pool.query('SELECT id FROM legal_mail_outbox WHERE sent_ms IS NULL AND next_ms<=? ORDER BY next_ms LIMIT 25',[Date.now()]);
 for(const {id} of rows){
  const db=await pool.getConnection();try{await db.beginTransaction();const [r]=await db.query('SELECT * FROM legal_mail_outbox WHERE id=? FOR UPDATE',[id]);if(!r||r.sent_ms||Number(r.next_ms)>Date.now()){await db.rollback();continue;}
   try{await deliver(r.recipient,r.subject,r.body);await db.query('UPDATE legal_mail_outbox SET sent_ms=?,attempts=attempts+1 WHERE id=?',[Date.now(),id]);}
   catch{await db.query('UPDATE legal_mail_outbox SET attempts=attempts+1,next_ms=? WHERE id=?',[Date.now()+600000,id]);}
   await db.commit();
  }catch(e){await db.rollback();console.error('Legal mail queue transaction failed',e);}finally{db.release();}
 }
 }catch(e){console.error('Legal mail queue failed',e);}finally{busy=false;}};
 void tick();setInterval(()=>void tick(),60000).unref();
}
