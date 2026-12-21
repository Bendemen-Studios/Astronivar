import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validGa4,readConsent,consentLifetime,analyticsPath} from '../src/shared/legal.js';
import {legalConfig} from '../src/server/legal-config.js';
test('analytics is off unless a valid GA4 measurement ID and affirmative consent exist',()=>{
 assert.equal(legalConfig({}).ga4,'G-WH2JZC224Y');assert.equal(legalConfig({GA4_MEASUREMENT_ID:''}).ga4,'');assert.equal(legalConfig({}).hosting,'Virtyx');assert.match(legalConfig({}).address,/Forel 2c, 3225 PA Hellevoetsluis/);assert.equal(validGa4('G-1234567890'),'G-1234567890');assert.equal(validGa4('GTM-123456'),'');assert.equal(validGa4('G-<script>'),'');
 assert.equal(readConsent(null),null);assert.equal(readConsent('true'),null);assert.equal(readConsent('garbage'),null);
 const value=JSON.stringify({choice:'accept',at:10});
 assert.equal(readConsent(value,10),'accept');assert.equal(readConsent(value,10+consentLifetime),null);
 assert.equal(readConsent(JSON.stringify({choice:'reject',at:10}),20),'reject');assert.equal(readConsent(value,9),null);
});
test('analytics only uses allowlisted public paths and config never exposes server secrets',()=>{
 assert.equal(analyticsPath('/campaign/123'),'/');assert.equal(analyticsPath('/privacy'),'/privacy');assert.equal(analyticsPath('/?table=secret'),'/');
 const config=legalConfig({DB_PASSWORD:'secret',MOLLIE_API_KEY:'secret',LEGAL_ADDRESS:'Test address'});
 assert.equal(config.address,'Test address');assert.ok(!JSON.stringify(config).includes('secret'));
});
test('analytics script is absent on rejection and disable flag is set before opt-in',async()=>{
 const originalWindow=Object.getOwnPropertyDescriptor(globalThis,'window'),originalDocument=Object.getOwnPropertyDescriptor(globalThis,'document'),originalLocation=Object.getOwnPropertyDescriptor(globalThis,'location');
 const w:Record<string,unknown>={},scripts:unknown[]=[];
 Object.defineProperty(globalThis,'window',{value:w,configurable:true});
 Object.defineProperty(globalThis,'document',{value:{cookie:'',createElement:()=>({}),head:{append:(script:unknown)=>scripts.push(script)}},configurable:true});
 Object.defineProperty(globalThis,'location',{value:{hostname:'example.test',origin:'https://example.test',pathname:'/privacy'},configurable:true});
 try {
  const {setAnalytics}=await import('../src/client/analytics.js');
  setAnalytics('G-1234567890',false);assert.equal(scripts.length,0);assert.equal(w['ga-disable-G-1234567890'],true);
  setAnalytics('G-1234567890',true);assert.equal(scripts.length,1);assert.equal(w['ga-disable-G-1234567890'],false);
  setAnalytics('G-1234567890',false);assert.equal(w['ga-disable-G-1234567890'],true);
 } finally {
  for(const [key,descriptor] of [['window',originalWindow],['document',originalDocument],['location',originalLocation]] as const) {
   if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);
  }
 }
});
