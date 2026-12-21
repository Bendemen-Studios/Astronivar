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
 const crisis=['Een vrachtschip mist zijn bevoorradingsvenster','Twee handelshuizen eisen voorrang','Een noodsignaal onderbreekt de handelsroute','De havenarbeiders leggen het werk neer','Een storm sluit de buitenste dokken','Een onbekende vloot vraagt om onderdak'];
 return {title:crisis[(day-1)%crisis.length],story:place+' vraagt om een besluit. '+(trust<50?'De bewoners wantrouwen de autoriteiten.':'Lokale vrijwilligers bieden hulp aan.')+' Welke aanpak krijgt voorrang?',choices:['Organiseer een bevoorradingskonvooi','Onderhandel met de lokale vertegenwoordigers','Deel noodvoorraden uit aan bewoners']};
}
export function publicView(s:Cycle,user:string){
 const {votes,market,faction,...rest}=s;return {...rest,mine:votes[user]??null,total:Object.keys(votes).length};
}
