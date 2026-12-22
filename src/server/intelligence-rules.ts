import {createHash,randomUUID} from 'node:crypto';
import type {Intelligence,WorldEvent} from '../shared/intelligence.js';
import {AssetError} from './asset-rules.js';
const scenes=[
 {title:'The silent relay',description:'An abandoned communications relay broadcasts an encrypted distress signal. Petrovski Industrial patrols are closing in.',choices:['Investigate the signal','Warn the nearby settlements','Negotiate a safe corridor'],effects:['The crew discovers a hidden resistance frequency.','Settlements establish a civilian warning network.','A temporary corridor opens for neutral vessels.']},
 {title:'The drifting archive',description:'A wandering research vessel offers fragments of a map to an uncharted frontier. Rival explorers want the archive.',choices:['Share the archive openly','Protect the researchers','Exchange limited coordinates'],effects:['Independent explorers begin mapping the frontier.','Researchers become trusted local contacts.','A neutral exchange network forms around the archive.']},
 {title:'A station divided',description:'Workers aboard a crowded orbital station seek help after corporate supply restrictions threaten their livelihoods.',choices:['Organize a relief network','Mediate with station leadership','Expose the restrictions'],effects:['A civilian relief network gains a foothold.','Station leadership agrees to public negotiations.','Independent reporters investigate corporate supply practices.']},
 {title:'The glass frontier',description:'A strange radiation bloom interrupts navigation near a remote settlement. Scouts report a newly revealed passage.',choices:['Survey the passage','Secure the civilian route','Ask local pilots for guidance'],effects:['The crew charts a previously unknown passage.','Civilian vessels adopt a safer route.','Local pilots establish a navigation cooperative.']}
] as const;
export const DAY=86400000;
export const newIntelligence=():Intelligence=>({automatic:false,chapter:1,memory:[],event:null,history:[],nextAt:0});
export function createEvent(campaignId:string,chapter:number,now:number,prior?:string,custom=false):WorldEvent{
 const seed=createHash('sha256').update(campaignId).digest().readUInt32BE(0);
 const selected=scenes[(seed+chapter-1)%scenes.length];
 const s=custom&&selected===scenes[0]?{...selected,description:'An abandoned communications relay broadcasts an encrypted distress signal. Unknown patrols are closing in.',effects:['The crew discovers a hidden civilian frequency.',selected.effects[1],selected.effects[2]] as const}:selected;
 return {id:randomUUID(),title:s.title,description:prior?'Previously: '+prior+'\n\n'+s.description:s.description,choices:[...s.choices],effects:[...s.effects],deadline:now+DAY,votes:{}};
}
export function addMemory(s:Intelligence,text:string,now:number,source:'gm'|'event'='gm'){
 s.memory=[...s.memory,{id:randomUUID(),text,at:now,source}].slice(-50);
}
export function tally(event:WorldEvent,eligible:Set<string>){
 const counts=[0,0,0];for(const [user,v] of Object.entries(event.votes))if(eligible.has(user)&&Number.isInteger(v)&&v>=0&&v<3)counts[v]++;return counts;
}
export function settleEvent(s:Intelligence,eligible:Set<string>,now:number,choice?:number){
 const e=s.event;if(!e)throw new AssetError(409,'No active story event');
 const counts=tally(e,eligible);
 // A tie uses the earliest listed choice; no votes means no intervention.
 const selected=choice??counts.indexOf(Math.max(...counts));
 if(!Number.isInteger(selected)||selected<0||selected>2)throw new AssetError(400,'Invalid choice');
 const noVotes=choice===undefined&&!counts.some(Boolean);
 const outcome={id:e.id,title:e.title,choice:noVotes?'No decision':e.choices[selected],effect:noVotes?'The crew did not intervene before the event closed.':e.effects[selected],at:now};
 s.history=[...s.history,outcome].slice(-50);addMemory(s,outcome.title+': '+outcome.effect,now,'event');s.chapter++;s.event=null;s.nextAt=now+DAY;
}
export function publicNpc(data:any){return {name:String(data.name||'').slice(0,120),description:String(data.description||'').slice(0,700),location:String(data.location||'').slice(0,120),affiliation:String(data.affiliation||'').slice(0,120),condition:String(data.condition||'').slice(0,120)};}
