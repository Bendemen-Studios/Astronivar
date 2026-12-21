import type {Sheet} from './model.js';
export const archetypes=['Vanguard','Pathfinder','Engineer','Diplomat','Medic'] as const;
export type Archetype=typeof archetypes[number];
export const abilities=['Might','Agility','Focus','Logic','Presence','Resolve'] as const;
export const skills={Athletics:'Might',Stealth:'Agility',Piloting:'Agility',Marksmanship:'Agility',Perception:'Focus',Survival:'Focus',Engineering:'Logic',Medicine:'Logic',Negotiation:'Presence',Leadership:'Presence',Endurance:'Resolve'} as const;
export type Skill=keyof typeof skills;
export const skillNames=Object.keys(skills) as Skill[];
export const profiles:Record<Archetype,{mods:number[];health:number;specialty:Skill}>={
 Vanguard:{mods:[2,1,0,0,0,1],health:14,specialty:'Athletics'},
 Pathfinder:{mods:[0,2,1,0,0,1],health:11,specialty:'Piloting'},
 Engineer:{mods:[0,1,1,2,0,0],health:10,specialty:'Engineering'},
 Diplomat:{mods:[0,0,1,0,2,1],health:10,specialty:'Negotiation'},
 Medic:{mods:[0,0,1,2,1,0],health:11,specialty:'Medicine'}
};
export type Progression={archetype:Archetype;specialty:Skill;ranks:Partial<Record<Skill,number>>;wounds:number;lastRest:string|null;questsCompleted:number};
export const initialProgression=(archetype:Archetype,specialty:Skill=profiles[archetype].specialty):Progression=>({archetype,specialty,ranks:{},wounds:0,lastRest:null,questsCompleted:0});
export const levelFor=(xp:number)=>Math.min(20,1+Math.floor(Math.max(0,xp)/100));
export const rankLimit=(xp:number)=>Math.min(5,levelFor(xp));
export const trainCost=(p:Progression,s:Skill)=>25*((p.ranks[s]??0)+1);
export const abilityModifier=(p:Progression,a:typeof abilities[number])=>profiles[p.archetype].mods[abilities.indexOf(a)];
export const skillBonus=(p:Progression,s:Skill)=>abilityModifier(p,skills[s])+(p.ranks[s]??0)+(p.specialty===s?2:0)-Math.min(3,p.wounds);
export const skillFormula=(p:Progression,s:Skill)=>{const n=skillBonus(p,s);return '1d20'+(n>0?'+'+n:n<0?String(n):'');};
export function achievements(p:Progression,xp:number){
 return [levelFor(xp)>=2?'Rising Star':null,levelFor(xp)>=5?'Sector Veteran':null,Object.values(p.ranks).some(n=>n>=3)?'Specialist':null,p.questsCompleted>=1?'First Expedition':null,p.questsCompleted>=5?'Frontier Veteran':null].filter((x):x is string=>x!==null);
}
export type Gear={name:string;category:string;equipped:number;quantity:number};
export function combatProfile(sheet:Sheet,items:Gear[]){
 const p=sheet.progression;if(!p)return null;
 const equipped=items.filter(i=>i.equipped>0&&i.quantity>0);
 const weapon=equipped.find(i=>i.name.trim().toLowerCase()==='pulse carbine'&&i.category.toLowerCase()==='weapon')??equipped.find(i=>i.category.toLowerCase()==='weapon');
 const armor=equipped.find(i=>i.category.toLowerCase()==='armor'),shield=equipped.find(i=>i.category.toLowerCase()==='defense');
 const ranged=!!weapon,carbine=weapon?.name.trim().toLowerCase()==='pulse carbine';
 return {weapon:weapon?.name??'Unarmed',armor:armor?.name??'None',shield:shield?.name??'None',defense:10+abilityModifier(p,'Agility')+(armor?2:0)+(shield?1:0),attackBonus:skillBonus(p,ranged?'Marksmanship':'Athletics'),damageDie:(carbine?8:weapon?6:4) as 4|6|8,attackRange:carbine?6:weapon?4:1};
}
