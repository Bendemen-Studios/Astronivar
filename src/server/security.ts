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

// Keep a strong default; operators may explicitly choose a lower minimum.
export function passwordMinimum(env:NodeJS.ProcessEnv=process.env){
 const raw=env.PASSWORD_MIN_LENGTH??'12';
 const n=Number(raw);
 if(!/^\d+$/.test(raw)||!Number.isInteger(n)||n<6||n>128)throw Error('PASSWORD_MIN_LENGTH must be an integer between 6 and 128');
 return n;
}
export function bootstrapErrors(env:NodeJS.ProcessEnv=process.env){
 const issues:string[]=[];
 if(!env.ADMIN_EMAIL||!/^\S+@\S+\.\S+$/.test(env.ADMIN_EMAIL))issues.push('ADMIN_EMAIL must be a valid email address');
 const min=passwordMinimum(env),password=env.ADMIN_PASSWORD;
 if(!password||password.length<min||password.length>128||password.includes('replace-with-'))issues.push('ADMIN_PASSWORD must contain '+min+'–128 characters and not be the example password');
 return issues;
}
