import {analyticsPath,validGa4} from '../shared/legal';
type GaWindow=Window&{dataLayer?:unknown[];gtag?:(...args:unknown[])=>void;[key:string]:unknown};
let loaded='';
export function setAnalytics(id:string,accepted:boolean){
 id=validGa4(id);if(!id)return;
 const w=window as unknown as GaWindow;
 w['ga-disable-'+id]=!accepted;
 if(!accepted){
  if(loaded===id)w.gtag?.('consent','update',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  for(const entry of document.cookie.split(';')){
   const name=entry.trim().split('=')[0];if(!/^_ga(?:_|$)/.test(name))continue;
   document.cookie=name+'=; Max-Age=0; Path=/';
   const parts=location.hostname.split('.');
   for(let i=0;i<parts.length-1;i++)document.cookie=name+'=; Max-Age=0; Path=/; Domain='+parts.slice(i).join('.');
  }
  return;
 }
 if(loaded===id){
  w.gtag?.('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});return;
 }
 loaded=id;
 w.dataLayer=w.dataLayer??[];
 w.gtag=function(){w.dataLayer!.push(arguments);};
 w.gtag('consent','default',{analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
 w.gtag('consent','update',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
 w.gtag('js',new Date());
 const path=analyticsPath(location.pathname);
 w.gtag('config',id,{page_location:location.origin+path,page_title:path==='/'?'Astronivar':path.slice(1),page_referrer:'',send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,cookie_expires:15552000,cookie_update:false});
 w.gtag('event','page_view',{page_location:location.origin+path,page_title:path==='/'?'Astronivar':path.slice(1),page_referrer:''});
 const script=document.createElement('script');script.async=true;script.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);script.referrerPolicy='no-referrer';document.head.append(script);
}
