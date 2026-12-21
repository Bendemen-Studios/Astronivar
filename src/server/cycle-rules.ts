import {randomInt} from 'node:crypto';
import {z} from 'zod';
import type {Scene,Cycle} from '../shared/autonomy.js';
export const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
export function resolveVotes(votes:number[],draw=(n:number)=>randomInt(n)){
 const counts=[0,0,0];for(const v of votes)counts[v]++;
 const top=counts.flatMap((n,i)=>n===Math.max(...counts)?[i]:[]);
 return {counts,result:top[draw(top.length)],reason:!votes.length?'auto':top.length>1?'tie':'vote'};
}
export const sceneSchema=z.object({title:z.string().trim().min(2).max(100),story:z.string().trim().min(5).max(1200),choices:z.array(z.string().trim().min(2).max(160)).length(3).refine(a=>new Set(a).size===3)}).strict();
export function fallback(day:number,place:string,trust:number):Scene{
 const crisis=['A freighter misses its supply window','Two trading houses demand priority','A distress signal interrupts the trade route','Dockworkers go on strike','A storm closes the outer docks','An unknown fleet requests shelter'];
 return {title:crisis[(day-1)%crisis.length],story:place+' needs a decision. '+(trust<50?'Residents distrust the authorities.':'Local volunteers offer assistance.')+' Which approach should take priority?',choices:['Organize a supply convoy','Negotiate with local representatives','Distribute emergency supplies to residents']};
}
export function publicView(s:Cycle,user:string){
 const {votes,market,faction,...rest}=s;return {...rest,mine:votes[user]??null,total:Object.keys(votes).length};
}
