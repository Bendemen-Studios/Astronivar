import {randomBytes, scrypt as cb, timingSafeEqual, createHash} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(cb);
export async function hashPassword(password:string){
 const salt=randomBytes(16).toString('hex');
 const key=await scrypt(password,salt,64) as Buffer;
 return salt+':'+key.toString('hex');
}
export async function verifyPassword(password:string,encoded:string){
 if(!/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(encoded)) return false;
 const [salt,key]=encoded.split(':');
 const candidate=await scrypt(password,salt,64) as Buffer;
 return timingSafeEqual(candidate,Buffer.from(key,'hex'));
}
export const newToken=()=>randomBytes(32).toString('hex');
export const tokenHash=(token:string)=>createHash('sha256').update(token).digest('hex');
export function getToken(cookie?:string){return cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('lg_session='))?.slice(11).match(/^[a-f0-9]{64}$/)?.[0];}
