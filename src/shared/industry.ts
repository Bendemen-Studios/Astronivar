export const resources=['ore','alloy','components','services'] as const;
export type Resource=typeof resources[number];
export const facilities={
 mine:{name:'Extraction mine',cost:1200,input:null,output:'ore',amount:12,sites:['planet','moon']},
 refinery:{name:'Refinery',cost:2000,input:{resource:'ore',amount:8},output:'alloy',amount:4,sites:['planet','moon','station']},
 factory:{name:'Components factory',cost:3200,input:{resource:'alloy',amount:3},output:'components',amount:2,sites:['planet','moon','station']},
 estate:{name:'Commercial estate',cost:1500,input:null,output:'services',amount:3,sites:['planet','moon','station']},
 colony:{name:'Colony outpost',cost:6000,input:{resource:'components',amount:1},output:'services',amount:8,sites:['planet','moon']},
 station:{name:'Orbital facility',cost:8500,input:{resource:'components',amount:2},output:'services',amount:12,sites:['station']}
} as const;
export type Facility=keyof typeof facilities;
export const facilityKeys=['mine','refinery','factory','estate','colony','station'] as const;
export const basePrices:Record<Resource,number>={ore:20,alloy:65,components:160,services:35};
export type Stock=Record<Resource,number>;
export type IndustryState={facilities:Facility[];stock:Stock;automation:boolean;autoSell:Resource|null;lastCycle:string|null;day:string;traded:number;contractDay:string|null;influence:number;revision:number;log:string[];siteId:string|null};
export type Contract={resource:Resource;quantity:number;reward:number};
export type IndustryBusiness={id:string;name:string;site:string|null;siteKind:string|null;siteId:string|null;balance:number;state:IndustryState;canManage:boolean;contract:Contract;competition:number;buyPrices:Record<Resource,number>;sellPrices:Record<Resource,number>};
export type IndustryOffer={id:string;direction:'incoming'|'outgoing';partner:string;business:string;site:string;resource:Resource;quantity:number;price:number;status:'open'|'filled'|'cancelled';sellerBusinessId:string;allianceId:string};
export type IndustryView={day:string;businesses:IndustryBusiness[];alliances:{id:string;alias:string}[];offers:IndustryOffer[];automaticPaused:boolean};
