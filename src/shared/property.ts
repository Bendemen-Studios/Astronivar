export const holdingKinds=['estate','colony','station'] as const;
export type HoldingKind=typeof holdingKinds[number];
export const holdings={
 estate:{name:'Estate',cost:1500,sites:['planet','moon','station'],resource:'services',income:9,sale:26,population:0},
 colony:{name:'Colony',cost:6000,sites:['planet','moon'],resource:'ore',income:10,sale:15,population:100},
 station:{name:'Station',cost:8500,sites:['station'],resource:'services',income:12,sale:26,population:50}
} as const;
export type HoldingState={level:number;workers:number;condition:number;stock:number;population:number;lastCycle:string|null;saleDay:string|null;sold:number;log:string[]};
export type Holding={id:string;name:string;kind:HoldingKind;site:string|null;ownerRef:string;revision:number;state:HoldingState;archived:boolean;automation:boolean;canManage:boolean};
export type HoldingsView={holdings:Holding[];locations:{id:string;name:string;kind:string}[];accounts:{id:string;name:string;balance:number}[];canBuild:boolean;automaticPaused:boolean;day:string};
export const upkeep=(s:HoldingState)=>20*s.level+5*s.workers;
export const upgradeCost=(kind:HoldingKind,level:number)=>Math.ceil(holdings[kind].cost/2)*level;
