import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('public language pages are crawlable HTML with reciprocal canonical links and valid JSON-LD',()=>{
 for(const path of ['about','nl']){
  const html=readFileSync('public/'+path+'/index.html','utf8');
  assert.match(html,new RegExp('rel="canonical" href="https://astronivar.com/'+path+'/"'));
  assert.match(html,/hreflang="nl"/);assert.match(html,/hreflang="en"/);assert.match(html,/<h1>.*<\/h1>/);
  assert.doesNotThrow(()=>JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]));
 }
 const sitemap=readFileSync('public/sitemap.xml','utf8');assert.match(sitemap,/https:\/\/astronivar.com\/about\//);assert.match(sitemap,/https:\/\/astronivar.com\/nl\//);
 assert.match(readFileSync('public/robots.txt','utf8'),/Sitemap: https:\/\/astronivar.com\/sitemap.xml/);
});
