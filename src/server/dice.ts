import {randomInt} from 'node:crypto';
import type {DiceResult,DieResult} from '../shared/model.js';
export class DiceError extends Error {}
// Original, system-agnostic arithmetic dice notation. No eval or custom code.
export function rollDice(expression:string,random:(min:number,max:number)=>number=randomInt):DiceResult {
 const formula=expression.toLowerCase().replace(/\s+/g,'');
 if(formula.length===0||formula.length>120||!/^\+?(?:\d{0,2}d(?:100|20|12|10|8|6|4|2)|\d{1,4})(?:[+-](?:\d{0,2}d(?:100|20|12|10|8|6|4|2)|\d{1,4}))*$/.test(formula))throw new DiceError('Invalid dice formula');
 const terms=formula.match(/[+-]?[^+-]+/g)||[];
 if(terms.length>20)throw new DiceError('Too many dice terms');
 const groups:DieResult[]=[];let modifier=0,count=0;
 const plan:{sides:number;amount:number;sign:1|-1}[]=[];
 for(const raw of terms){
  const sign=raw.startsWith('-')?-1:1,term=raw.replace(/^[+-]/,'');
  if(term.includes('d')){const [amountText,sidesText]=term.split('d');const amount=Number(amountText||1),sides=Number(sidesText);count+=amount;if(amount<1||count>50)throw new DiceError('Use between 1 and 50 dice');plan.push({sides,amount,sign});}
  else modifier+=sign*Number(term);
 }
 if(!count)throw new DiceError('At least one die is required');
 if(Math.abs(modifier)>10000)throw new DiceError('Modifier too large');
 for(const {sides,amount,sign} of plan)groups.push({sides,sign,values:Array.from({length:amount},()=>random(1,sides+1))});
 return {groups,modifier,total:groups.reduce((sum,g)=>sum+g.sign*g.values.reduce((a,b)=>a+b,0),modifier)};
}

// Physical dice are entered in formula order. Never generate replacement values.
export function recordNumeric(expression:string,values:readonly number[]):DiceResult{
 if(!Array.isArray(values)||values.length<1||values.length>50)throw new DiceError('Enter 1 to 50 physical die results');
 let index=0;
 const result=rollDice(expression,(min,max)=>{
  const value=values[index++];
  if(!Number.isInteger(value)||value<min||value>=max)throw new DiceError('Physical die result is missing or out of range');
  return value;
 });
 if(index!==values.length)throw new DiceError('Too many physical die results');
 return result;
}

// Ability checks use exactly one positive d20 plus an optional flat modifier.
export function d20Check(result:DiceResult,dc:number,naturalOutcomes=false){
 if(!Number.isInteger(dc)||dc<1||dc>40||result.groups.length!==1||result.groups[0].sides!==20||result.groups[0].sign!==1||result.groups[0].values.length!==1)throw new DiceError('A difficulty check requires one d20 plus a modifier');
 const face=result.groups[0].values[0];return {difficulty:dc,passed:naturalOutcomes&&face===20?true:naturalOutcomes&&face===1?false:result.total>=dc};
}
