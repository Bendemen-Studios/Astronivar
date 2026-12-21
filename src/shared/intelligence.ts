export type Memory={id:string;text:string;at:number;source:'gm'|'event'};
export type WorldEvent={id:string;title:string;description:string;choices:[string,string,string];effects:[string,string,string];deadline:number;votes:Record<string,number>};
export type Outcome={id:string;title:string;choice:string;effect:string;at:number};
export type Intelligence={automatic:boolean;chapter:number;memory:Memory[];event:WorldEvent|null;history:Outcome[];nextAt:number};
export type IntelligenceView=Omit<Intelligence,'event'>&{event:(Omit<WorldEvent,'votes'>&{myVote:number|null;counts:number[]})|null;eligible:boolean;mode:'manual'|'automatic';npcs:{id:string;name:string}[]};
