import type {CommercialTier} from '../shared/ip-licenses';
export type Contract={id:string;tier:CommercialTier;testMode:boolean;status:string;paidUntil:number;active:boolean;cancelRequested:boolean;renewalStopped:boolean;renewalSet:boolean;revoked:boolean;indieIneligible:boolean;checkoutUrl?:string};
export type LicenseAccount={free:boolean;commercial:Contract[];rulebooks?:{en:boolean;nl:boolean}};
export class LicenseApiError extends Error{constructor(public status:number,message:string){super(message);}}
export async function licenseRequest<T>(path:string,body?:unknown):Promise<T>{
 const response=await fetch('/api/licenses/'+path,{credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 const data=await response.json().catch(()=>null);
 if(!response.ok)throw new LicenseApiError(response.status,response.status===401?'Sign in required':data?.error||'Request failed');
 if(data===null)throw new LicenseApiError(502,'Invalid server response');
 return data;
}
export function hasDownloadAccess(account:LicenseAccount|null){return !!account&&(account.free||account.commercial.some(c=>c.active));}
