import {MAX_CREDITS,MAX_ITEMS} from './model.js';
export type MarketDraft={locationId:string;factionId:string|null;name:string;category:string;basePrice:number;stock:number;targetStock:number;modifier:number;blackMarket:boolean;blocked:boolean;visible:boolean;eventNote:string};
export type MarketListing=MarketDraft & {id:string;revision:number;locationName:string;factionName:string|null;reputation:number;buyPrice:number;sellPrice:number};
export type MarketTrade={id:string;storeRef:string;storeName:string;itemName:string;locationName:string;side:'buy'|'sell';quantity:number;unitPrice:number;total:number;createdAt:string};
export type MarketData={listings:MarketListing[];trades:MarketTrade[];nextBefore:string|null};
export const newMarket=():MarketDraft=>({locationId:'',factionId:null,name:'',category:'Grondstof',basePrice:100,stock:100,targetStock:100,modifier:100,blackMarket:false,blocked:false,visible:true,eventNote:''});
export const COMMODITIES=[['Fuel','Fuel'],['Minerals','Materials'],['Food','Supplies'],['Technology','Components'],['Medical supplies','Supplies']] as const;
export function marketPrices(base:number,stock:number,target:number,modifier:number,reputation:number,blackMarket:boolean){
 const scarcity=Math.max(.5,Math.min(3,1+(target-stock)/target));
 const mid=Math.max(1,Math.min(MAX_CREDITS,Math.round(base*scarcity*modifier/100*(blackMarket?1.25:1))));
 const rep=Math.max(-100,Math.min(100,reputation))/100;
 // Non-overlapping spread, even at maximum reputation.
 return {buyPrice:Math.max(1,Math.min(MAX_CREDITS,Math.ceil(mid*(1.15-.1*rep)))),sellPrice:Math.max(1,Math.min(MAX_CREDITS,Math.floor(mid*(.75+.1*rep))))};
}
export function tradeTotal(unitPrice:number,quantity:number){
 const total=unitPrice*quantity;
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>MAX_ITEMS||!Number.isSafeInteger(total)||total<1||total>MAX_CREDITS)throw Error('Trade value exceeds limits');
 return total;
}

export function quoteTrade(m:Pick<MarketListing,'basePrice'|'stock'|'targetStock'|'modifier'|'reputation'|'blackMarket'>,side:'buy'|'sell',quantity:number){
 if(!Number.isInteger(quantity)||quantity<1||quantity>MAX_ITEMS)throw Error('Invalid quantity');
 const after=m.stock+(side==='buy'?-quantity:quantity);
 if(after<0||after>MAX_ITEMS)throw Error('Insufficient market capacity');
 // Symmetric midpoint quote for purchases and resales of equal size.
 const prices=marketPrices(m.basePrice,(m.stock+after)/2,m.targetStock,m.modifier,m.reputation,m.blackMarket);
 const unitPrice=side==='buy'?prices.buyPrice:prices.sellPrice;
 return {unitPrice,total:tradeTotal(unitPrice,quantity),stock:after};
}
