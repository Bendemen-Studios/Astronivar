export type Scene={title:string;story:string;choices:string[]}
export type Cycle=Scene & {day:number;hours:number;due:number|null;remaining:number;ai:boolean;source:string;votes:Record<string,number>;market:string|null;faction:string|null;marketName:string;factionName:string;prosperity:number;trust:number}
export type Entry=Scene & {day:number;result:number;counts:number[];reason:string;effects:string;at:number}
export type GalaxyView=Omit<Cycle,'votes'|'market'|'faction'> & {mine:number|null;total:number;history:Entry[];configured:boolean}
export const effects=[{stock:10,rep:0,wealth:4,trust:0},{stock:0,rep:3,wealth:0,trust:4},{stock:-5,rep:1,wealth:-2,trust:6}]
