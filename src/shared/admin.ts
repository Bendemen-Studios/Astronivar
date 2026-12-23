import type {CampaignMode,PlanGrant,Tier} from './plans.js';
export type AdminCampaign={id:string;name:string;owner:string;mode:CampaignMode;members:number;tier:Tier;paidTier:Tier;grant?:PlanGrant;live:boolean};
export type AdminOverview={users:number;admins:number;campaigns:AdminCampaign[];activeGifts:number;paidCampaigns:number;liveSessions:number};
export const adminTabs=['overview','gifting','users','billing','safety','system'] as const;
export type AdminTab=typeof adminTabs[number];
