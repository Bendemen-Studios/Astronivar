import type {CatalogImport} from './story.js';
const headers=['kind','name','category','model','source'] as const;
export function parseCatalog(text:string):unknown[]{
 const input=text.replace(/^\uFEFF/,'').trim();
 if(!input)throw Error('Empty catalog');
 if(input.startsWith('[')){const result=JSON.parse(input);if(!Array.isArray(result))throw Error('Expected JSON array');return result;}
 const rows:string[][]=[];let row:string[]=[],field='',quoted=false,closed=false;
 function finishField(){row.push(field);field='';closed=false;}
 function finishRow(){finishField();if(row.some(x=>x.trim()))rows.push(row);row=[];}
 for(let i=0;i<input.length;i++){const ch=input[i];
  if(quoted){if(ch==='"'&&input[i+1]==='"'){field+='"';i++;}else if(ch==='"'){quoted=false;closed=true;}else field+=ch;continue;}
  if(ch===',' ){finishField();continue;}
  if(ch==='\r'||ch==='\n'){if(ch==='\r'&&input[i+1]==='\n')i++;finishRow();continue;}
  if(closed)throw Error('Invalid data after CSV quote');
  if(ch==='"'){if(field)throw Error('Invalid CSV quote');quoted=true;}else field+=ch;
 }
 if(quoted)throw Error('Unclosed CSV quote');finishRow();
 const head=rows.shift()?.map(x=>x.trim().toLowerCase())||[];
 if(head.length!==5||headers.some(h=>!head.includes(h)))throw Error('CSV header: kind,name,category,model,source');
 return rows.map((r,i)=>{if(r.length!==head.length)throw Error('Invalid CSV row '+(i+2));return Object.fromEntries(head.map((k,j)=>[k,r[j].trim()])) as CatalogImport;});
}
