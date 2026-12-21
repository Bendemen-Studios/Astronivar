import {randomInt} from 'node:crypto';
import {NARRATIVE_DICE,NARRATIVE_SYMBOLS,emptyNarrativePool,emptyNarrativeCounts,type NarrativeDie,type NarrativePool,type NarrativeResult,type NarrativeSymbol,type NarrativeCounts} from '../shared/model.js';
import {DiceError} from './dice.js';
// Functional outcome frequencies, not artwork or rulebook content.
// References: public dice probability reference tables and publisher's quickstart
// (see README). Faces are plain semantic identifiers, independently encoded.
type Face=readonly NarrativeSymbol[];
const S:NarrativeSymbol='success', A:NarrativeSymbol='advantage', F:NarrativeSymbol='failure', T:NarrativeSymbol='threat', L:NarrativeSymbol='light', D:NarrativeSymbol='dark';
const empty:Face=[];
const faceTable:Record<NarrativeDie,readonly Face[]>={
 boost:[empty,empty,[S],[S,A],[A],[A,A]],
 ability:[empty,[S],[S],[S,S],[A],[A],[S,A],[A,A]],
 proficiency:[empty,[S],[S],[S,S],[S,S],[A],[S,A],[S,A],[S,A],[A,A],[A,A],['triumph']],
 setback:[empty,empty,[F],[F],[T],[T]],
 difficulty:[empty,[F],[F,F],[T],[T],[T],[T,T],[F,T]],
 challenge:[empty,[F],[F],[F,F],[F,F],[T],[T],[F,T],[F,T],[T,T],[T,T],['despair']],
 force:[[D],[D],[D],[D],[D],[D],[D,D],[L],[L],[L,L],[L,L],[L,L]]
};
export function rollNarrative(input:Partial<NarrativePool>,rng:(min:number,max:number)=>number=randomInt):NarrativeResult{
 const pool=emptyNarrativePool();
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!NARRATIVE_DICE.includes(k as NarrativeDie)))throw new DiceError('Invalid narrative pool');
 for(const die of NARRATIVE_DICE){const n=input[die]??0;if(!Number.isInteger(n)||n<0||n>50)throw new DiceError('Invalid narrative pool');pool[die]=n;}
 const total=Object.values(pool).reduce((a,b)=>a+b,0);if(total<1||total>50)throw new DiceError('Use between 1 and 50 dice');
 const counts=emptyNarrativeCounts();
 const faces:NarrativeResult['faces']=[];
 for(const die of NARRATIVE_DICE)for(let i=0;i<pool[die];i++){
  const table=faceTable[die],symbols=[...table[rng(0,table.length)]];
  faces.push({die,symbols});for(const symbol of symbols)counts[symbol]++;
 }
 return summarize(counts,total===pool.force,pool,faces);
}
export function narrativeFormula(pool:NarrativePool){return NARRATIVE_DICE.filter(d=>pool[d]>0).map(d=>pool[d]+' '+d).join(', ');}

function summarize(counts:NarrativeCounts,forceOnly:boolean,pool:NarrativePool,faces:NarrativeResult['faces']):NarrativeResult{
 const netSuccess=counts.success+counts.triumph-counts.failure-counts.despair;
 const netAdvantage=counts.advantage-counts.threat;
 return {kind:'narrative',pool,faces,counts,netSuccess,netAdvantage,check:forceOnly?'force':netSuccess>0?'success':'failure'};
}
// A player may enter raw symbol totals from real dice. No physical faces or pool
// are invented: the empty arrays explicitly represent unrecorded face details.
export function recordNarrative(input:Partial<NarrativeCounts>,forceOnly=false):NarrativeResult{
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!NARRATIVE_SYMBOLS.includes(k as NarrativeSymbol)))throw new DiceError('Invalid manual symbols');
 const counts=emptyNarrativeCounts();
 for(const symbol of NARRATIVE_SYMBOLS){
  const n=input[symbol]??0;
  if(!Number.isInteger(n)||n<0||n>(symbol==='triumph'||symbol==='despair'?50:100))throw new DiceError('Invalid manual symbols');
  counts[symbol]=n;
 }
 const sum=Object.values(counts).reduce((a,b)=>a+b,0);
 if(sum>100)throw new DiceError('Maximum 100 physical symbols');
 if(forceOnly&&(sum!==counts.light+counts.dark||sum===0))throw new DiceError('Force-only roll must contain only Force points');
 return summarize(counts,forceOnly,emptyNarrativePool(),[]);
}
