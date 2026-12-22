import {abilities,skills,profiles} from './progression.js';
export const licenseVersion='2026-12-22-v2';
export const commercialTiers=['basic','advanced','indie_basic','indie_advanced'] as const;
export type CommercialTier=typeof commercialTiers[number];
export const commercialPrices={basic:80000,advanced:120000,indie_basic:8000,indie_advanced:12000} as const;
export const indieRevenueCapCents=500000;
export const indieTeamCap=5;
export const isIndie=(tier:unknown):tier is 'indie_basic'|'indie_advanced'=>tier==='indie_basic'||tier==='indie_advanced';
export const requiresCredit=(tier:string)=>tier!=='advanced'&&tier!=='indie_advanced';
export const qualifiesForIndie=(teamSize:unknown,revenueCents:unknown)=>typeof teamSize==='number'&&Number.isInteger(teamSize)&&teamSize>=1&&teamSize<=indieTeamCap&&typeof revenueCents==='number'&&Number.isSafeInteger(revenueCents)&&revenueCents>=0&&revenueCents<=indieRevenueCapCents;

export const grossCents=(tier:CommercialTier)=>Math.round(commercialPrices[tier]*1.21);
export const licenseAmount=(tier:CommercialTier)=>({currency:'EUR',value:(grossCents(tier)/100).toFixed(2)});
export const licenseNames={free:'Free License',basic:'Basic Commercial License',advanced:'Advanced Commercial License',indie_basic:'Indie Basic License',indie_advanced:'Indie Advanced License'} as const;
export const licenseTerms=[
 'Bendemen grants a non-exclusive, non-transferable license to use and adapt the specifically downloadable Astronivar Core materials in your own original universe and finished products. You may distribute incorporated materials, not resell or sublicense the standalone asset pack or source files as a competing asset library.',
 'Astronivar Nexus, its characters, factions, stories, locations, branding, logos, platform source code, third-party content and player-created materials are not licensed. Generic d20 mechanics and independently created material are not claimed as exclusive rights. Do not imply endorsement or use the Astronivar brand as the name of your product.',
 'Free License: only non-commercial use, with credit “Based on Astronivar Core by Bendemen”. No sales, paid access, advertising, sponsorship or other commercial exploitation of the licensed materials. The free grant has no fixed end date, subject to compliance.',
 'Basic Commercial License: commercial use with visible credit “Based on Astronivar Core by Bendemen” in the product and its credits or legal page. Advanced Commercial License: the same commercial use without this contractual credit requirement. Mandatory rights and third-party notices remain unaffected.',
 'Indie Basic License permits commercial use with the same attribution as Basic; Indie Advanced License waives that contractual credit requirement. Both are limited to independent creators or teams of at most five people (including the creator and contributors working on the licensed products), not controlled by or acting as nominees for larger organizations. No sublicensing. The license covers the named licensee only.',
 'For Indie eligibility, aggregate gross revenue from all products and services using Astronivar Core over any rolling twelve months must not exceed EUR 5,000 excluding VAT, before platform fees, commissions, costs or profit calculations. Include sales, subscriptions, advertising, crowdfunding, sponsorship and other related commercial income, across platforms and related businesses. Artificial splitting of projects, companies or accounts to evade the cap is prohibited. Keep reasonable records and provide evidence on request; Bendemen does not automatically monitor turnover.',
 'Indie licensees must declare eligibility truthfully at checkout, monitor it continuously and report loss of eligibility promptly on the licenses page. On exceeding the revenue or team limit, or otherwise ceasing to qualify, stop new commercial use until a standard Commercial License is active. Reporting stops Indie rights and requests cancellation of its renewal. After cancellation is confirmed, purchase the corresponding standard license at the stated full price; no automatic charge, credit or prorated refund is applied by the platform. Contact Bendemen about any adjustment or disputed eligibility; mandatory rights remain unaffected.',
 'Commercial licenses are for the named Dutch business only, require an adult authorized representative, and cost EUR 800 or EUR 1,200 per year excluding 21% VAT (EUR 968 or EUR 1,452 including VAT) for standard licenses, or EUR 80 or EUR 120 per year excluding VAT (EUR 96.80 or EUR 145.20 including VAT) for Indie licenses. The first payment authorizes annual automatic renewal via Mollie. Cancel renewal on the licenses page before the next charge; cancellation preserves rights until the paid term ends. No new commercial exploitation or distribution of licensed materials after expiry; already lawfully distributed copies remain unaffected.',
 'Rights start only when payment is verified in live mode; test payments grant no commercial rights. A failed renewal does not extend the paid term. Refund or chargeback may end commercial rights for the refunded term. Material breach may result in termination after reasonable notice and an opportunity to remedy where appropriate. Mandatory statutory rights are unaffected.',
 'You retain rights to your own original contributions. Dutch law governs, without excluding mandatory legal protections. Contact info@bendemen.nl for questions, complaints, invoices and licensing outside the Netherlands. See Imprint and Privacy Policy for provider and processing information.'
] as const;
export const licenseTermsText=licenseTerms.join('\n\n');
export const coreAssetPack={
 name:'Astronivar Core — Starter asset pack',version:'1.0',licensor:'Bendemen',licenseVersion,
 contents:{
  rules:{title:'Core d20 quick reference',text:'Roll one twenty-sided die and add the agreed flat modifier. A check succeeds if the total meets or exceeds the difficulty (1–40). A game master may set the difficulty according to the fictional situation. Physical dice may be used. Track health, strain and experience independently. The group defines its own attributes, skills, world and narrative consequences.'},
  progression:{abilityOrder:abilities,skills,archetypes:profiles,levelRule:'Level = 1 + floor(lifetime XP / 100), capped at 20.',trainingRule:'Spend 25 × (current skill rank + 1) available XP to raise a skill by one. Maximum rank is the lower of level and 5.',checkRule:'Roll 1d20 + related ability modifier + skill rank + 2 if the skill is your specialty − wounds (maximum penalty 3). Compare against the agreed difficulty.',recoveryRule:'At most once per in-world day, restore half of maximum health rounded up (up to maximum), set strain to zero and remove one wound. In manual mode the GM approves rest.',questReward:'25 XP per completed progression quest.'},
  characterSheet:{name:'',species:'',career:'',biography:'',health:10,maxHealth:10,strain:0,maxStrain:10,attributes:[],skills:[],experience:0,inventory:[],notes:''},
  campaignSheet:{name:'',originalUniverse:'',era:'',date:'',location:'',premise:'',crew:[],factions:[],missions:[],sessionNotes:''},
  encounterSheet:{title:'',location:'',participants:[],objectives:[],difficulty:10,consequences:'',notes:''}
 }
};
