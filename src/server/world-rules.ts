import {createHash} from 'node:crypto';
import {z} from 'zod';
import {type WorldState,type Site,type Terrain,siteKinds,cellIndex,distance,inside} from '../shared/world.js';
import type {Cell} from '../shared/story.js';
import {newStory} from '../shared/story.js';
export const worldCell=z.object({x:z.number().int().min(0).max(15),y:z.number().int().min(0).max(11)}).strict();
const uuid=z.string().uuid(),rev=z.number().int().positive(),short=(n:number)=>z.string().trim().min(1).max(n);
export const worldAction=z.discriminatedUnion('action',[
 z.object({action:z.literal('settings'),revision:rev,allowExploration:z.boolean()}).strict(),
 z.object({action:z.literal('reveal'),revision:rev,cell:worldCell,reveal:z.boolean()}).strict(),
 z.object({action:z.literal('join'),revision:rev,characterId:uuid}).strict(),
 z.object({action:z.literal('move'),revision:rev,characterId:uuid,to:worldCell}).strict(),
 z.object({action:z.literal('site'),revision:rev,id:short(64),name:short(100),description:short(600),npc:short(100)}).strict(),
 z.object({action:z.literal('activate'),revision:rev,id:short(64)}).strict(),
 z.object({action:z.literal('encounter'),revision:rev,id:short(64)}).strict(),
 z.object({action:z.literal('quest'),revision:rev,id:short(64)}).strict(),
 z.object({action:z.literal('reward'),revision:rev,questId:uuid}).strict(),
 z.object({action:z.literal('ai'),revision:rev}).strict()
]);
const biomes:Record<string,{name:string;terrain:Terrain[]}>={
 'Nexara':{name:'Metropolitan',terrain:['urban','industrial','plain','ridge']},
 'Meridian Prime':{name:'Trade hub',terrain:['urban','plain','water','forest']},
 'Cinderreach':{name:'Volcanic desert',terrain:['desert','ridge','industrial','plain']},
 'Cryova':{name:'Glacial',terrain:['ice','ridge','plain','water']},
 'Veridia':{name:'Verdant',terrain:['forest','plain','water','ridge']},
 'Mirehaven':{name:'Wetlands',terrain:['water','forest','plain','urban']},
 'Asteris':{name:'Research frontier',terrain:['plain','ridge','forest','water']},
 'Veyra Station':{name:'Orbital station',terrain:['industrial','urban','vacuum','plain']}
};
const siteNames=['Landing concourse','Relay district','Exchange market','Survey laboratory','Watchpost','Signal ruins','Community clinic'];
const names=['Iona Vale','Tarin Vos','Mira Sen','Lio Venn','Arden Sol','Nera Olin','Ves Rook','Sera Dain','Keir Noll','Eli Marr'];
const premises=['A docking coordinator tracks incoming crews.','Residents are organizing a new neighborhood.','Independent merchants need a reliable shipment.','Researchers need help verifying unusual signals.','A patrol is seeking a peaceful solution to a dispute.','Old relay structures hold unexplained records.','A medical team needs supplies for local residents.'];
export function generateWorld(name:string,kind:string,custom=false):WorldState{
 const width=12,height=8,hash=createHash('sha256').update('living-galaxy-world-v1:'+name.normalize('NFKC').toLowerCase()).digest();
 const biome=(!custom&&biomes[name])||(kind==='station'?{name:'Orbital station',terrain:['industrial','urban','vacuum','plain'] as Terrain[]}:{name:'Frontier',terrain:['plain','ridge','forest','desert'] as Terrain[]});
 const terrain=Array.from({length:width*height},(_,i)=>biome.terrain[hash[i%32]+i*13&3]);
 const positions=[[1,4],[4,2],[4,5],[7,2],[9,4],[8,6],[2,1]];
 const sites:Site[]=positions.map(([x,y],i)=>({id:'site-'+i,x,y,name:siteNames[i],kind:siteKinds[i],description:premises[i],npc:names[(hash[i]+i)%names.length],questId:null,reward:i===0?0:100+i*25}));
 // Navigable spine connects every location, regardless of generated terrain.
 for(const s of sites){for(let x=1;x<=s.x;x++)terrain[4*width+x]='plain';for(let y=Math.min(s.y,4);y<=Math.max(s.y,4);y++)terrain[y*width+s.x]='plain';terrain[cellIndex(s,width)]=s.kind==='landing'||s.kind==='market'?'industrial':'urban';}
 const state:WorldState={width,height,terrain,revealed:[],sites,tokens:[],allowExploration:false,biome:biome.name,activeSite:sites[0].id,source:'rules'};
 revealAround(state,sites[0]);return state;
}
export function revealAround(s:WorldState,c:Cell){const set=new Set(s.revealed);for(let y=0;y<s.height;y++)for(let x=0;x<s.width;x++)if(distance(c,{x,y})<=1)set.add(y*s.width+x);s.revealed=[...set].sort((a,b)=>a-b);}
export function canTraverse(s:WorldState,from:Cell,to:Cell){return inside(s,to)&&distance(from,to)===1&&!['water','ridge','vacuum'].includes(s.terrain[cellIndex(to,s.width)]);}
export function isRevealed(s:WorldState,c:Cell){return inside(s,c)&&s.revealed.includes(cellIndex(c,s.width));}
export function projectWorld(s:WorldState,gm:boolean,owned:Set<string>){
 return {...s,terrain:s.terrain.map((t,i)=>gm||s.revealed.includes(i)?t:null),sites:s.sites.filter(x=>gm||isRevealed(s,x)),tokens:s.tokens.filter(x=>gm||isRevealed(s,x)).map(x=>({...x,canControl:gm||owned.has(x.characterId)})),activeSite:s.sites.some(x=>x.id===s.activeSite&&(gm||isRevealed(s,x)))?s.activeSite:null};
}
export function siteQuest(site:Site,location:string){
 return {...newStory(),name:('Local assignment: '+site.name+' · '+location).slice(0,120),description:site.description+' Speak with '+site.npc+' and coordinate a resolution with your crew.',visible:true,status:'active' as const,location,objectives:[{text:'Investigate the situation and gather information',done:false},{text:'Work together to resolve the local assignment',done:false}],reward:site.reward+' credits to campaign treasury'};
}
export const aiWorldSchema=z.object({sites:z.array(z.object({id:short(64),name:short(100),description:short(600),npc:short(100)}).strict()).length(7)}).strict();

export function siteActivity(site:Site,day:string){
 const activities=['receiving visitors','checking supply records','coordinating local volunteers','negotiating service contracts','reviewing relay traffic','preparing for the next shift'];
 const h=createHash('sha256').update(site.id+site.name+day).digest();return site.npc+' is '+activities[h[0]%activities.length]+'.';
}
export function sharedPositionAllowed(previous:Cell|undefined,to:Cell){return inside({width:8,height:6},to)&&(previous?distance(previous,to)<=1:to.x===0&&to.y===0);}
