export const TIERS={
 free:{name:'Free',players:2,gm:1,cents:0,ai:false},
 adventure:{name:'Adventure Tier',players:4,gm:1,cents:350,ai:false},
 hyperspace:{name:'Hyperspace Tier',players:8,gm:1,cents:750,ai:true},
 star_cruiser:{name:'Star Cruiser Tier',players:12,gm:1,cents:1250,ai:true},
 death_star:{name:'Death Star Tier',players:18,gm:1,cents:2000,ai:true}
} as const;
export type Tier=keyof typeof TIERS;
export type PaidTier=Exclude<Tier,'free'>;
export type CampaignMode='manual'|'automatic';
export type PlanView={tier:Tier;mode:CampaignMode;aiAllowed:boolean;players:number;gms:number;maxPlayers:number;overLimit:boolean;owner:boolean;member:boolean;inviteCode?:string;billingEnabled:boolean;testMode:boolean;billing?:{tier:PaidTier;state:string;paidUntil:number;canCancel:boolean;canResume:boolean}};
export const eur=(tier:Tier)=>(TIERS[tier].cents/100).toFixed(2);
