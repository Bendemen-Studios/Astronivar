import {z} from 'zod';
import {archetypes,skillNames,initialProgression,rankLimit,trainCost,profiles,type Skill,type Progression} from '../shared/progression.js';
import type {CharacterDraft,Sheet} from '../shared/model.js';
import {AssetError} from './asset-rules.js';
const revision=z.number().int().min(1).max(2147483647);
export const selection=z.object({archetype:z.enum(archetypes),specialty:z.enum(skillNames as [Skill,...Skill[]])}).strict();
const skill=z.enum(skillNames as [Skill,...Skill[]]);
export const progressionSchema=z.object({archetype:z.enum(archetypes),specialty:skill,ranks:z.record(skill,z.number().int().min(1).max(5)),wounds:z.number().int().min(0).max(3),lastRest:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),questsCompleted:z.number().int().min(0).max(1000000000)}).strict();
export const progressionAction=z.discriminatedUnion('action',[
 selection.extend({action:z.literal('adopt'),revision}),z.object({action:z.literal('train'),skill,revision}).strict(),z.object({action:z.literal('rest'),revision}).strict(),z.object({action:z.literal('wound'),wounds:z.number().int().min(0).max(3),revision}).strict()
]);
export function startSheet(sheet:Sheet,chosen:z.infer<typeof selection>,fresh:boolean):Sheet{
 if(sheet.progression)throw new AssetError(409,'Progression already enabled');
 const p=initialProgression(chosen.archetype,chosen.specialty),hp=profiles[p.archetype].health;
 return {...sheet,...(fresh?{health:hp,maxHealth:hp,strain:0,maxStrain:10,attributes:[],skills:[]}:{}),progression:p};
}
export function preserveManaged(previous:CharacterDraft,next:CharacterDraft,gm:boolean){
 const p=previous.sheet.progression;
 // Progression can only be changed through the dedicated, revision-checked action.
 if(next.sheet.progression&&(!p||JSON.stringify(next.sheet.progression)!==JSON.stringify(p)))throw new AssetError(403,'Use progression actions to update training');
 if(p){
  if(!gm&&(['health','maxHealth','strain','maxStrain'] as const).some(k=>next.sheet[k]!==previous.sheet[k]))throw new AssetError(403,'Use recovery or ask the GM to change health');
  next.sheet.progression=p;
 }
}
export function applyProgression(c:CharacterDraft,b:z.infer<typeof progressionAction>,gm:boolean,automatic:boolean,day:string):CharacterDraft{
 if(c.status!=='active')throw new AssetError(409,'Only active characters can progress');
 const next=structuredClone(c);
 if(b.action==='adopt'){next.sheet=startSheet(next.sheet,{archetype:b.archetype,specialty:b.specialty},false);return next;}
 const p=next.sheet.progression;if(!p)throw new AssetError(409,'Enable progression first');
 if(b.action==='train'){const rank=p.ranks[b.skill]??0,cost=trainCost(p,b.skill);if(rank>=rankLimit(c.xpTotal)||c.xpAvailable<cost)throw new AssetError(409,'Insufficient XP or level for that training');p.ranks[b.skill]=rank+1;next.xpAvailable-=cost;}
 else if(b.action==='wound'){if(!gm)throw new AssetError(403,'Only GM may set wounds');p.wounds=b.wounds;}
 else {if(!gm&&!automatic)throw new AssetError(403,'Manual recovery requires GM approval');if(p.lastRest===day)throw new AssetError(409,'Already rested today');p.lastRest=day;next.sheet.health=Math.min(next.sheet.maxHealth,next.sheet.health+Math.max(1,Math.ceil(next.sheet.maxHealth/2)));next.sheet.strain=0;p.wounds=Math.max(0,p.wounds-1);}
 return next;
}
export function rewardProgression(p:Progression,xpTotal:number,xpAvailable:number){
 const reward=Math.min(25,1000000000-xpTotal);return {progression:{...p,questsCompleted:Math.min(1000000000,p.questsCompleted+1)},xpTotal:xpTotal+reward,xpAvailable:xpAvailable+reward};
}

// Generated encounters only persist actual damage, never arbitrary token HP edits.
export function applyDamage(sheet:Sheet,damage:number):Sheet{
 if(!sheet.progression||damage<=0)return sheet;
 const hp=Math.max(0,sheet.health-damage),p=sheet.progression;
 return {...sheet,health:hp,progression:{...p,wounds:sheet.health>0&&hp===0?Math.min(3,p.wounds+1):p.wounds}};
}
