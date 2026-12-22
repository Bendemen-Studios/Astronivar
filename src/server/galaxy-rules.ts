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
 ['Nexara',460,430],['Meridian Prime',535,405],['Ilyon',425,355],['Asteris',570,620],['Cinderreach',775,735],
 ['Veyra Station',780,420],['Korran',650,280],['Veridia',665,455],['Nimbus Reach',250,685],['Cryova',195,790],
 ['Mirehaven',380,795],['Outer Drift',145,550]
].map(([name,x,y])=>({name:String(name),x:Number(x),y:Number(y),kind:name==='Outer Drift'?'system':name==='Veyra Station'?'station':'planet',region:'',description:'',hidden:false,archived:false}) as LocationDraft);
// Optional example links, with original game-master-adjustable durations/costs.
export const starterRoutes:{a:string;b:string;hours:number;fuelCost:number}[]=[
 {a:'Nexara',b:'Meridian Prime',hours:4,fuelCost:2},{a:'Nexara',b:'Ilyon',hours:5,fuelCost:2},
 {a:'Meridian Prime',b:'Asteris',hours:12,fuelCost:4},{a:'Meridian Prime',b:'Veridia',hours:8,fuelCost:3},
 {a:'Veridia',b:'Veyra Station',hours:10,fuelCost:3},{a:'Veridia',b:'Korran',hours:7,fuelCost:2},
 {a:'Asteris',b:'Cinderreach',hours:9,fuelCost:3},{a:'Asteris',b:'Mirehaven',hours:11,fuelCost:3},
 {a:'Mirehaven',b:'Cryova',hours:9,fuelCost:2},{a:'Cryova',b:'Nimbus Reach',hours:6,fuelCost:2},
 {a:'Nimbus Reach',b:'Outer Drift',hours:8,fuelCost:3},{a:'Ilyon',b:'Outer Drift',hours:18,fuelCost:5},
 {a:'Cinderreach',b:'Veyra Station',hours:16,fuelCost:5}
];

// Neutral, editable starting points for Core campaigns.
export function coreAtlas(start:string){
 const names=[start,...['Frontier outpost','Uncharted system','Transit hub'].filter(n=>n.toLowerCase()!==start.toLowerCase())].slice(0,3);
 const locations:LocationDraft[]=names.map((name,i)=>({name,x:[430,650,250][i],y:[430,270,650][i],kind:i===2?'system':'station',region:'',description:'',hidden:false,archived:false}));
 return {locations,routes:names.slice(1).map((b,i)=>({a:names[0],b,hours:8+i*4,fuelCost:2+i}))};
}
