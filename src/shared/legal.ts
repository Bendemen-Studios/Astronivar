export const termsVersion='2026-12-22-v4';
export const legalPaths=['/terms','/privacy','/disclaimer','/imprint','/cookies','/guidelines','/report'] as const;
export type LegalPath=typeof legalPaths[number];
export type PublicLegalConfig={operator:string;representative:string;address:string;kvk:string;vat:string;email:string;phone:string;hosting:string;hostingCountry:string;retention:string;ga4:string};
export const consentKey='astronivar-cookie-v1';
export const consentLifetime=180*86400000;
export function validGa4(value:string){return /^G-[A-Z0-9]{4,20}$/.test(value)?value:'';}
export function readConsent(value:string|null,now=Date.now()):'accept'|'reject'|null{
 try{const c=JSON.parse(value??'null');return c&&(c.choice==='accept'||c.choice==='reject')&&Number.isFinite(c.at)&&c.at<=now&&now-c.at<consentLifetime?c.choice:null;}catch{return null;}
}
export function analyticsPath(path:string){return legalPaths.includes(path as LegalPath)?path:'/';}
