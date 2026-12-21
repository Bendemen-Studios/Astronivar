import 'dotenv/config';
import mariadb from 'mariadb';
import {readFile,readdir} from 'node:fs/promises';
import { resolve } from 'node:path';
import {randomUUID} from 'node:crypto';
import {hashPassword} from './security.js';
export const pool=mariadb.createPool({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),user:process.env.DB_USER||'living_galaxy',password:process.env.DB_PASSWORD,database:process.env.DB_NAME||'living_galaxy',connectionLimit:10,bigIntAsNumber:true,timezone:'Z'});
export async function migrate(){
 const conn=await pool.getConnection();
 try {
  const lock=await conn.query("SELECT GET_LOCK(CONCAT(DATABASE(), ':lg_migrations'), 30) AS acquired");
  if(Number(lock[0].acquired)!==1) throw Error('Could not lock migrations');
  await conn.query('CREATE TABLE IF NOT EXISTS schema_migrations (version VARCHAR(255) PRIMARY KEY, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
  const files=(await readdir(resolve('migrations'))).filter(f=>/^\d+_.*\.sql$/.test(f)).sort();
  for(const file of files){
   if((await conn.query('SELECT version FROM schema_migrations WHERE version=?',[file])).length) continue;
   const sql=await readFile(resolve('migrations',file),'utf8');
   for(const statement of sql.split(';').map(s=>s.trim()).filter(Boolean)) await conn.query(statement);
   await conn.query('INSERT INTO schema_migrations(version) VALUES (?)',[file]);
  }
  const users=await conn.query('SELECT COUNT(*) AS count FROM users');
  if(Number(users[0].count)===0){
   const {ADMIN_EMAIL:email,ADMIN_NAME:name='Administrator',ADMIN_PASSWORD:password}=process.env;
   if(!email||!/^\S+@\S+\.\S+$/.test(email)||!password||password.length<12||password.includes('replace-with-')) throw Error('Set ADMIN_EMAIL and a unique ADMIN_PASSWORD (12+ characters)');
   await conn.query('INSERT INTO users (id,email,name,password_hash,is_admin) VALUES (?,?,?,?,TRUE)',[randomUUID(),email.trim().toLowerCase(),name,await hashPassword(password)]);
   console.log('Initial administrator created.');
  }
 } finally {try {await conn.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':lg_migrations'))");} finally {conn.release();}}
}
