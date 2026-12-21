import {createHash} from 'node:crypto';
import type {Week,GlobalMission,Timeline} from '../shared/multiplayer.js';
const zone='Europe/Amsterdam';
const formatter=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const dayMs=86400000;
function localParts(ms:number){
 const p=Object.fromEntries(formatter.formatToParts(new Date(ms)).filter(x=>x.type!=='literal').map(x=>[x.type,Number(x.value)]));
 return {year:p.year,month:p.month,day:p.day,hour:p.hour,minute:p.minute,second:p.second};
}
function sundayAtTen(day:number){
 const desired=day+10*3600000;
 let guess=desired;
 for(let i=0;i<3;i++){const p=localParts(guess),actual=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);guess+=desired-actual;}
 return guess;
}
export function missionWeek(now=Date.now()):Week{
 const p=localParts(now),today=Date.UTC(p.year,p.month-1,p.day);
 let sunday=today-new Date(today).getUTCDay()*dayMs;
 if(now<sundayAtTen(sunday))sunday-=7*dayMs;
 return {key:new Date(sunday).toISOString().slice(0,10),startsAt:sundayAtTen(sunday),endsAt:sundayAtTen(sunday+7*dayMs)};
}
const missions=[
 ['Frontier Relief','A distant colony is running short of supplies. Your crew must secure aid and arrange a safe handover.',['Negotiate a supply agreement','Plan the convoy and coordinate the crew','Narrate the delivery and its consequences']],
 ['Signal Beyond the Rim','An unusual transmission reaches the sector. Investigate together before it vanishes.',['Gather leads and compare theories','Coordinate an expedition and meaningful dice checks','Report what the crew discovered']],
 ['Merchant Compact','Several traders seek a trustworthy group to settle a dispute over goods and contracts.',['Meet the merchants and establish priorities','Agree on a fair trade plan as a party','Describe the outcome and new relationships']],
 ['Lost Archive','An old navigation archive has surfaced. The crew must decide what to safeguard and who to trust.',['Investigate the archive’s origins','Collaborate on recovering or protecting the records','Present a shared account of the discovery']],
 ['Harbor Under Pressure','A busy spaceport faces disruptions and competing demands from local residents.',['Speak with affected crews and residents','Coordinate a response with your party','Resolve the situation and report its effects']],
 ['Diplomatic Passage','Two communities need a neutral group to help reopen peaceful relations.',['Hear both communities’ concerns','Roleplay a joint negotiation','Record an agreement or lessons learned']],
 ['Salvage Initiative','A drifting civilian vessel offers a chance to help stranded travelers and recover useful equipment.',['Agree on a rescue and salvage strategy','Coordinate a shared encounter or dice scene','Describe the rescue and distribution of recovered goods']],
 ['Festival of the Stars','A local community is organizing a gathering and needs crews to help with preparations.',['Find partners and define your role','Work together on transport, supplies or entertainment','Narrate the festival’s conclusion']],
 ['Frontier Survey','Settlers are considering a new outpost and need a reliable survey of the surrounding region.',['Gather information and choose survey objectives','Roleplay the expedition as a team','Present a recommendation to the settlers']],
 ['Guild Exchange','Independent craftspeople are seeking new clients and cooperative opportunities.',['Identify a business or craft opportunity','Arrange a team negotiation or demonstration','Document the resulting agreement']],
 ['The Missing Courier','A courier has gone missing on a routine route, leaving unfinished deliveries.',['Interview contacts and locate clues','Plan and carry out a search as a group','Resolve the courier’s fate or report the evidence']],
 ['Border Beacon','An abandoned communications beacon could reconnect isolated communities.',['Investigate the beacon and its surroundings','Coordinate repairs or another group solution','Describe the restored contact and future prospects']]
] as const;
const modifiers=['Local contacts request discretion.','An independent observer wants a fair result.','The crew must agree how to share responsibilities.','A rival group is pursuing a different solution.','The community prefers a peaceful approach.','Supplies are limited, so coordination matters.'];
export function generateMission(week:Week):GlobalMission{
 const h=createHash('sha256').update('living-galaxy-week-v1:'+week.key).digest();
 // Sequential rotation avoids identical adjacent mission themes.
 const ordinal=Math.floor(Date.parse(week.key+'T00:00:00Z')/(7*dayMs));
 const m=missions[((ordinal%missions.length)+missions.length)%missions.length];
 return {...week,title:m[0],narrative:m[1]+' '+modifiers[h[0]%modifiers.length],objectives:[...m[2]]};
}
export const normalize=(s:string|undefined|null)=>(s||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en-US');
// The old default name and its replacement refer to the same shared timeline.
const normalizedContinuity=(s:string)=>{const n=normalize(s);return n==='living galaxy prime'?'astronivar prime':n;};
export function sameContinuity(a:Timeline,b:Timeline){return !!normalizedContinuity(a.continuity)&&normalizedContinuity(a.continuity)===normalizedContinuity(b.continuity);}
export function timelineMatch(a:Timeline,b:Timeline){return sameContinuity(a,b)&&!!normalize(a.era)&&!!normalize(a.date)&&normalize(a.era)===normalize(b.era)&&normalize(a.date)===normalize(b.date);}
export function locationMatch(a:Timeline,b:Timeline){return !!normalize(a.location)&&normalize(a.location)===normalize(b.location);}
export function meetingPlayable(a:Timeline,b:Timeline,agreed:Timeline){return timelineMatch(a,b)&&timelineMatch(a,agreed)&&locationMatch(a,b)&&locationMatch(a,agreed);}
export function meetingSuggestion(a:Timeline,b:Timeline){
 if(!timelineMatch(a,b))return 'Different timeline — no shared encounter available.';
 if(locationMatch(a,b))return 'Arrange a shared tabletop scene at '+a.location+': exchange news, coordinate a joint quest or negotiate a trade partnership.';
 return 'Both campaigns share a timeline. Arrange travel to '+b.location+' before meeting for a cooperative scene.';
}
export function missionPoints(objectives:number,completed:number){return objectives*100+completed*100;}
export function ranked<T extends {points:number;alias:string}>(rows:T[]){
 return [...rows].sort((a,b)=>b.points-a.points||a.alias.localeCompare(b.alias)).map((r,i,all)=>({...r,rank:i===0||all[i-1].points!==r.points?i+1:all.findIndex(x=>x.points===r.points)+1}));
}
