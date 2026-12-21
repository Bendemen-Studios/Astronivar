import {z} from 'zod';
import {canManage,type Role,type LocationDraft,type ShipStatus} from '../shared/model.js';
export class GalaxyError extends Error{constructor(public status:number,message:string){super(message);}}
const str=(max:number)=>z.string().trim().max(max);
const int=(max:number)=>z.number().int().min(0).max(max);
const uuid=z.string().uuid().transform(v=>v.toLowerCase());
export const locationSchema=z.object({
 name:str(120).min(1),kind:z.enum(['planet','moon','station','system','other']),region:str(100),x:int(1000),y:int(1000),description:str(4000),hidden:z.boolean(),archived:z.boolean()
}).strict();
export const routeSchema=z.object({name:str(120).min(1),originId:uuid,destinationId:uuid,hours:int(1000000).min(1),fuelCost:int(1000000),hidden:z.boolean(),active:z.boolean()}).strict().refine(r=>r.originId!==r.destinationId,{message:'Choose different locations'});
export const statsSchema=z.object({hull:int(1000000),maxHull:int(1000000).min(1),shield:int(1000000),maxShield:int(1000000),fuel:int(1000000),maxFuel:int(1000000),cargoCapacity:int(1000000000),crewCapacity:int(250),hyperdrive:str(80)}).strict().refine(s=>s.hull<=s.maxHull&&s.shield<=s.maxShield&&s.fuel<=s.maxFuel,{message:'Current stat exceeds maximum'});
export const shipSchema=z.object({
 name:str(120).min(1),shipClass:str(100),ownerCharacterId:uuid.nullable(),locationId:uuid.nullable(),
 status:z.enum(['docked','active','damaged','retired','destroyed']),stats:statsSchema,notes:str(4000),upgrades:z.array(str(120).min(1)).max(50),
 crew:z.array(z.object({characterId:uuid,duty:str(80).min(1)}).strict()).max(250)
}).strict().superRefine((s,ctx)=>{
 if(s.crew.length>s.stats.crewCapacity)ctx.addIssue({code:'custom',path:['crew'],message:'Crew exceeds capacity'});
 if(new Set(s.crew.map(c=>c.characterId)).size!==s.crew.length)ctx.addIssue({code:'custom',path:['crew'],message:'Duplicate crew member'});
});
export const revisionSchema=z.number().int().min(1).max(2147483647);
export const canTravelShip=(role:Role,userId:string,ownerUserId:string|null,ownerStatus:string|null,status:ShipStatus)=>['docked','active'].includes(status)&&(canManage(role)||(role==='player'&&ownerUserId===userId&&ownerStatus==='active'));
export function routeEndpoints(a:string,b:string):[string,string]{a=a.toLowerCase();b=b.toLowerCase();if(a===b)throw new GalaxyError(400,'Choose different locations');return a<b?[a,b]:[b,a];}
export function travelOutcome(current:string|null,route:{originId:string;destinationId:string;active:boolean;fuelCost:number},fuel:number){
 if(!route.active)throw new GalaxyError(400,'Route is inactive');
 if(current!==route.originId&&current!==route.destinationId)throw new GalaxyError(400,'Ship is not at a route endpoint');
 if(fuel<route.fuelCost)throw new GalaxyError(400,'Insufficient fuel');
 return {destination:current===route.originId?route.destinationId:route.originId,fuel:fuel-route.fuelCost};
}
// A user-editable schematic starter atlas, not exact or canonical coordinates.
export const starterLocations:LocationDraft[]=[
 ['Coruscant',460,430],['Corellia',535,405],['Alderaan',425,355],['Naboo',570,620],['Tatooine',775,735],
 ['Nar Shaddaa',780,420],['Mandalore',650,280],['Kashyyyk',665,455],['Bespin',250,685],['Hoth',195,790],
 ['Dagobah',380,795],['Endor',145,550]
].map(([name,x,y])=>({name:String(name),x:Number(x),y:Number(y),kind:name==='Endor'?'system':name==='Nar Shaddaa'?'moon':'planet',region:'',description:'',hidden:false,archived:false}) as LocationDraft);
// Optional example links, with original game-master-adjustable durations/costs.
export const starterRoutes:{a:string;b:string;hours:number;fuelCost:number}[]=[
 {a:'Coruscant',b:'Corellia',hours:4,fuelCost:2},{a:'Coruscant',b:'Alderaan',hours:5,fuelCost:2},
 {a:'Corellia',b:'Naboo',hours:12,fuelCost:4},{a:'Corellia',b:'Kashyyyk',hours:8,fuelCost:3},
 {a:'Kashyyyk',b:'Nar Shaddaa',hours:10,fuelCost:3},{a:'Kashyyyk',b:'Mandalore',hours:7,fuelCost:2},
 {a:'Naboo',b:'Tatooine',hours:9,fuelCost:3},{a:'Naboo',b:'Dagobah',hours:11,fuelCost:3},
 {a:'Dagobah',b:'Hoth',hours:9,fuelCost:2},{a:'Hoth',b:'Bespin',hours:6,fuelCost:2},
 {a:'Bespin',b:'Endor',hours:8,fuelCost:3},{a:'Alderaan',b:'Endor',hours:18,fuelCost:5},
 {a:'Tatooine',b:'Nar Shaddaa',hours:16,fuelCost:5}
];
