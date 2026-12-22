export const TIERS={
 free:{name:'Free',players:2,gm:1,cents:0,ai:false},
 adventure:{name:'Adventure Tier',players:4,gm:1,cents:350,ai:false},
 voyager:{name:'Voyager Tier',players:8,gm:1,cents:750,ai:true},
 navigator:{name:'Navigator Tier',players:12,gm:1,cents:1250,ai:true},
 constellation:{name:'Constellation Tier',players:18,gm:1,cents:2000,ai:true}
} as const;
export type Tier=keyof typeof TIERS;
export type AccessTier=Tier|'open';
export const accessRules=(tier:AccessTier)=>tier==='open'?{players:Infinity,gm:1,ai:true}:TIERS[tier];
export type PaidTier=Exclude<Tier,'free'>;
export type CampaignMode='manual'|'automatic';
export type PlanGrant={id:string;tier:PaidTier;expiresAt:number|null};
export type AdminPlanGrant=PlanGrant & {grantedAt:number;grantedBy:string;reason:string;revokedAt:number|null;revokedBy:string|null;active:boolean};
export type PlanView={tier:Tier;mode:CampaignMode;aiAllowed:boolean;players:number;gms:number;maxPlayers:number|null;overLimit:boolean;owner:boolean;member:boolean;canPurchase:boolean;canGrant:boolean;grant?:PlanGrant;inviteCode?:string;billingEnabled:boolean;testMode:boolean;billing?:{tier:PaidTier;state:string;paidUntil:number;canCancel:boolean;canResume:boolean}};
export const eur=(tier:Tier)=>(TIERS[tier].cents/100).toFixed(2);
