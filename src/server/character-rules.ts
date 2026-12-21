import {z} from 'zod';
import {progressionSchema} from './progression-rules.js';
const line=(max:number)=>z.string().trim().max(max);
const int=(max:number)=>z.number().int().min(0).max(max);
const ratings=z.array(z.object({name:line(60).min(1),value:z.number().int().min(-100).max(100)})).max(30).superRefine((items,ctx)=>{
 const names=new Set<string>();for(const i of items){const k=i.name.toLowerCase();if(names.has(k))ctx.addIssue({code:'custom',message:'Duplicate rating name'});names.add(k);}
});
export const sheetSchema=z.object({progression:progressionSchema.optional(),health:int(100000),maxHealth:int(100000).min(1),strain:int(100000),maxStrain:int(100000).min(1),attributes:ratings,skills:ratings,notes:line(4000)}).superRefine((s,ctx)=>{
 if(s.health>s.maxHealth)ctx.addIssue({code:'custom',path:['health'],message:'Health exceeds maximum'});
 if(s.strain>s.maxStrain)ctx.addIssue({code:'custom',path:['strain'],message:'Strain exceeds maximum'});
});
export const characterSchema=z.object({name:line(100).min(1),species:line(100),career:line(100),biography:line(4000),sheet:sheetSchema,ownerId:z.string().uuid().nullable(),status:z.enum(['active','retired','deceased']),xpTotal:int(1000000000),xpAvailable:int(1000000000)}).superRefine((c,ctx)=>{if(c.xpAvailable>c.xpTotal)ctx.addIssue({code:'custom',path:['xpAvailable'],message:'Available XP exceeds total XP'});});
export const characterUpdateSchema=z.object({character:characterSchema,revision:z.number().int().min(1).max(2147483647)});
