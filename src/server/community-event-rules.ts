import {randomInt,createHash} from 'node:crypto';
import {z} from 'zod';
import {eventRoles,type EventWindow,type EventScene,type EventState,type EventRole,type EventChapter,type EventResult} from '../shared/community-event.js';
const DAY=86400000;
const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function localParts(ms:number){return Object.fromEntries(fmt.formatToParts(ms).filter(x=>x.type!=='literal').map(x=>[x.type,Number(x.value)]));}
function localTen(date:number){const desired=date+10*3600000;let guess=desired;for(let i=0;i<3;i++){const p=localParts(guess);guess+=desired-Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);}return guess;}
function firstSunday(year:number,month:number){const first=Date.UTC(year,month,1);return first+((7-new Date(first).getUTCDay())%7)*DAY;}
function windowFor(year:number,month:number):EventWindow{const day=firstSunday(year,month);return {key:new Date(day).toISOString().slice(0,7),startsAt:localTen(day),endsAt:localTen(day+7*DAY),registrationOpensAt:localTen(day-14*DAY)};}
export function eventSchedule(now=Date.now()){
 const p=localParts(now),window=windowFor(p.year,p.month-1);
 return {window,next:now<window.startsAt?window:windowFor(p.year,p.month)};
}
export function registrationStart(startsAt:number){const p=localParts(startsAt);return localTen(Date.UTC(p.year,p.month-1,p.day)-14*DAY);}
export function registrationOpen(w:EventWindow,now:number){return now>=w.registrationOpensAt&&now<w.startsAt;}
export function featuredWindow(schedule:ReturnType<typeof eventSchedule>,now:number){return eventDay(schedule.window,now)?schedule.window:schedule.next;}
export function eventDay(window:EventWindow,now:number){
 if(now<window.startsAt||now>=window.endsAt)return null;
 const p=localParts(window.startsAt),first=Date.UTC(p.year,p.month-1,p.day);
 for(let i=1;i<=7;i++){const closesAt=localTen(first+i*DAY);if(now<closesAt)return {day:i,closesAt};}
 return null;
}
const templates=[
 ['The Meridian Echo','A drifting relay is broadcasting fragments from an abandoned research archive. An independent crew has seven days to recover its secrets.'],
 ['Cinderreach Accord','Independent settlements gather on an orbital hub to avoid a corporate monopoly. A temporary coalition must negotiate a lasting resolution.'],
 ['The Lantern Passage','Civilian vessels are stranded beyond a damaged navigation network. Volunteers gather to chart a passage before a stellar storm closes it.'],
 ['The Silent Foundry','A dormant orbital foundry has restarted without warning. Volunteers must investigate the source and secure the station for its residents.']
] as const;
export function fallbackEvent(key:string):EventState{
 const h=createHash('sha256').update('astronivar-community:'+key).digest(),t=templates[h[0]%templates.length];
 return {title:t[0],premise:t[1],source:'rules',chapter:null,history:[],finale:null};
}
const stages=['Rendezvous','The first lead','Behind the signal','A difficult choice','The frontier crossing','The final approach','The last decision'];
export function fallbackScene(state:EventState,day:number):EventScene{
 const previous=state.history.at(-1)?.outcome;
 return {title:stages[day-1],story:((previous?previous+' ':'')+state.premise+' The gathered crew must agree how to approach the next obstacle.').slice(0,1300),choices:[
 {text:'Survey the area and identify a safe route',role:'Pathfinder',difficulty:12},
 {text:'Repair equipment and stabilize the situation',role:'Engineer',difficulty:12},
 {text:'Coordinate with local contacts and secure cooperation',role:day%2?'Diplomat':'Vanguard',difficulty:12}
 ]};
}
export const creationSchema=z.object({title:z.string().trim().min(3).max(100),premise:z.string().trim().min(20).max(900)}).strict();
const choiceSchema=z.object({text:z.string().trim().min(3).max(160),role:z.enum(eventRoles),difficulty:z.number().int().min(8).max(16)}).strict();
export const sceneSchema=z.object({title:z.string().trim().min(3).max(100),story:z.string().trim().min(15).max(1300),choices:z.tuple([choiceSchema,choiceSchema,choiceSchema])}).strict().refine(s=>new Set(s.choices.map(c=>c.text.toLowerCase())).size===3,'Choices must be distinct');
export const outcomeSchema=z.object({outcome:z.string().trim().min(10).max(1200)}).strict();
export function rollEvent(role:EventRole,choice:EventScene['choices'][number],random=randomInt){const die=random(1,21),bonus=role===choice.role?3:0;return {die,bonus,passed:die+bonus>=choice.difficulty};}
export function settleChapter(chapter:EventChapter,counts:number[],successes:number[]):EventResult{
 const votes=counts.reduce((a,b)=>a+b,0),winner=votes?counts.indexOf(Math.max(...counts)):-1;
 const choice=winner<0?null:chapter.choices[winner].text,success=winner<0?0:successes[winner];
 return {day:chapter.day,title:chapter.title,choice,votes,successes:success,outcome:choice===null?'No volunteers acted before the chapter closed; the expedition moved forward cautiously.':success*2>=counts[winner]?'The crew chose to '+choice.toLowerCase()+'. Their coordinated efforts succeeded.':'The crew chose to '+choice.toLowerCase()+'. Complications arose, but the survivors regrouped and continued.',source:'rules'};
}
export function canAct(window:EventWindow,chapter:EventChapter|null,day:number,now:number){return !!chapter&&chapter.day===day&&now>=window.startsAt&&now<window.endsAt&&now<chapter.closesAt;}
