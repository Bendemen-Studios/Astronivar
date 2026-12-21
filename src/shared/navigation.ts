import type {GalaxyLocation,GalaxyRoute} from './model.js';
export type PathResult={legs:{fromId:string;toId:string;route:GalaxyRoute}[];hours:number;fuel:number};
export function findGalaxyPath(locations:GalaxyLocation[],routes:GalaxyRoute[],origin:string,destination:string,metric:'hours'|'fuel'='hours'):PathResult|null{
 const nodes=new Set(locations.filter(l=>!l.archived).map(l=>l.id));
 if(!nodes.has(origin)||!nodes.has(destination)||origin===destination)return null;
 const adjacency=new Map<string,{to:string;route:GalaxyRoute}[]>();
 for(const r of routes){if(!r.active||!nodes.has(r.originId)||!nodes.has(r.destinationId))continue;for(const [a,b] of [[r.originId,r.destinationId],[r.destinationId,r.originId]]){const links=adjacency.get(a)??[];links.push({to:b,route:r});adjacency.set(a,links);}}
 const dist=new Map<string,number>([[origin,0]]),prev=new Map<string,{fromId:string;toId:string;route:GalaxyRoute}>(),visited=new Set<string>();
 while(true){
  let current:string|undefined,best=Infinity;for(const [id,d] of dist)if(!visited.has(id)&&d<best){best=d;current=id;}
  if(current===undefined||current===destination)break;
  visited.add(current);
  for(const edge of adjacency.get(current)??[]){if(visited.has(edge.to))continue;const cost=best+(metric==='hours'?edge.route.hours:edge.route.fuelCost);if(cost<(dist.get(edge.to)??Infinity)){dist.set(edge.to,cost);prev.set(edge.to,{fromId:current,toId:edge.to,route:edge.route});}}
 }
 if(!prev.has(destination))return null;
 const legs:PathResult['legs']=[];let at=destination;
 while(at!==origin){const leg=prev.get(at);if(!leg)return null;legs.unshift(leg);at=leg.fromId;}
 return {legs,hours:legs.reduce((s,l)=>s+l.route.hours,0),fuel:legs.reduce((s,l)=>s+l.route.fuelCost,0)};
}
