import {z} from 'zod';
import {universe} from '../shared/universe.js';
import type {UniverseKind,UniverseProfile} from '../shared/universe-builder.js';
export const universeDraftSchema=z.object({
 name:z.string().trim().min(1).max(120),
 premise:z.string().trim().min(1).max(4000),
 technology:z.string().trim().max(500),
 tone:z.string().trim().max(500)
}).strict();
export const universeCreationSchema=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('nexus')}).strict(),
 universeDraftSchema.extend({kind:z.literal('custom')})
]);
export const universeUpdateSchema=universeDraftSchema.extend({revision:z.number().int().positive().max(4294967294)});
export const settingKind=(value:unknown):UniverseKind=>value==='custom'?'custom':'nexus';
export const initialFactions=(kind:UniverseKind)=>kind==='custom'?[]:universe.factions;
export function universeFromRow(row:any):UniverseProfile{
 const kind=settingKind(row.universe_kind);
 return kind==='custom'?{kind,name:row.universe_name,premise:row.universe_premise,technology:row.universe_technology||'',tone:row.universe_tone||'',revision:Number(row.universe_revision)}:{kind,name:'Astronivar Nexus',premise:universe.premise,technology:'',tone:'',revision:1};
}
export function shareSetting(a:UniverseKind,b:UniverseKind){return a===b;}
export function narratorSetting(kind:UniverseKind){
 return kind==='custom'?'Use only the custom setting supplied in the campaign context and its established lore. Do not introduce Astronivar Nexus factions, locations or other Nexus lore.':'The setting is Astronivar Nexus. Petrovski Industrial is a monopolistic megacorporation; Galax Rebellion is the resistance.';
}
