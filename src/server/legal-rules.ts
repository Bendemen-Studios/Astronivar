import {z} from 'zod';
import {TIERS,eur,type PaidTier} from '../shared/plans.js';
import {termsVersion} from '../shared/legal.js';
export const privacyKinds=['access','correction','erasure','restriction','objection','portability'] as const;
export const reportKinds=['illegal','community','privacy','appeal'] as const;
export const privacySchema=z.object({kind:z.enum(privacyKinds),details:z.string().trim().max(2000).default(''),confirm:z.literal(true)}).strict();
export const reportSchema=z.object({kind:z.enum(reportKinds),locator:z.string().trim().min(3).max(500),reason:z.string().trim().min(15).max(2000),email:z.string().email().max(254).or(z.literal('')).optional(),goodFaith:z.literal(true)}).strict();
export const decisionSchema=z.object({status:z.enum(['review','resolved','dismissed']),response:z.string().trim().min(10).max(2000),action:z.enum(['none','suspend','restore']).default('none'),targetUserId:z.string().uuid().optional()}).strict().refine(b=>b.action==='none'||!!b.targetUserId&&b.status==='resolved','Account action requires a resolved decision and explicit target');
export const privacyDecision=z.object({status:z.enum(['review','completed','declined']),response:z.string().trim().min(10).max(2000),erase:z.boolean().default(false)}).strict();
export function purchaseSummary(tier:PaidTier,origin:string){
 const t=TIERS[tier];return [
 'Astronivar / Bendemen — subscription agreement, terms version '+termsVersion,
 'Bendemen · Forel 2c, 3225 PA Hellevoetsluis, Netherlands · KvK 82882851 · VAT NL003743768B81 · info@bendemen.nl',
 t.name+' — €'+eur(tier)+' per month, VAT included; one campaign, maximum 1 GM and '+t.players+' players; '+(t.ai?'optional AI GM':'no AI GM')+'.',
 'Purchasers must be at least 18 years old. Recurring monthly payment via Mollie. You may cancel renewal online at any time; access continues until the paid period ends. No payment is required to join a campaign.',
 'Consumers can withdraw within the applicable statutory period, generally 14 days after conclusion; use My account > Subscriptions > Withdraw. A withdrawal is separate from cancellation. Any refund and applicable legal rights are handled under consumer law. Contact info@bendemen.nl for help.',
 'Service begins on successful payment. No waiver of statutory withdrawal rights is requested. Virtual credits and items have no monetary value.',
 'Terms of service: '+origin+'/terms · Privacy: '+origin+'/privacy · Imprint: '+origin+'/imprint'
 ].join('\n\n');
}
