import {test} from 'node:test';
import assert from 'node:assert/strict';
import {transform} from 'esbuild';
import config from '../vite.config.js';
test('Vite uses automatic JSX runtime for components without a default React import',async()=>{
 const options=config as {esbuild?:{jsx?:'automatic'|'transform'|'preserve'}};
 assert.equal(options.esbuild?.jsx,'automatic');
 const result=await transform("import {useState} from 'react'; export function Page(){const [count]=useState(1);return <><p>{count}</p></>}",{loader:'tsx',jsx:options.esbuild?.jsx,format:'esm'});
 assert.match(result.code,/react\/jsx-runtime/);
 assert.doesNotMatch(result.code,/\bReact\.(?:createElement|Fragment)\b/);
});
