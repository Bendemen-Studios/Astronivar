import {z} from 'zod';
import {defaultHouseRules,defaultGmPrep,type ToolkitView} from '../shared/toolkit.js';
const dc=z.number().int().min(1).max(40);
const text=(max:number)=>z.string().trim().max(max);
const nonempty=(max:number)=>text(max).min(1);
export const houseRulesSchema=z.object({
 summary:text(4000),easy:dc,standard:dc,hard:dc,naturalOutcomes:z.boolean(),
 rules:z.array(z.object({title:nonempty(120),text:nonempty(2000)}).strict()).max(30)
}).strict().refine(b=>b.easy<=b.standard&&b.standard<=b.hard,'Difficulty presets must be in ascending order');
export const gmPrepSchema=z.object({
 sessionTitle:text(120),agenda:text(8000),privateNotes:text(12000),
 checklist:z.array(z.object({text:nonempty(250),done:z.boolean()}).strict()).max(50)
}).strict();
export const toolkitUpdate=z.object({revision:z.number().int().min(0).max(4294967294),rules:houseRulesSchema,prep:gmPrepSchema}).strict();
export const presetSchema=z.enum(['easy','standard','hard']);
const parse=(s:any)=>typeof s==='string'?JSON.parse(s):s;
export function projectToolkit(row:any,manage:boolean):ToolkitView{
 return {revision:row?Number(row.revision):0,rules:row?houseRulesSchema.parse(parse(row.public_rules)):defaultHouseRules(),prep:manage?(row?gmPrepSchema.parse(parse(row.gm_prep)):defaultGmPrep()):null};
}
