import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {RenderBoundary,RenderFallback} from '../src/client/render-boundary.js';
test('page boundary renders healthy children without hiding the page',()=>{
 const html=renderToStaticMarkup(createElement(RenderBoundary,{section:'Characters',children:createElement('h1',null,'Characters')}));
 assert.match(html,/<h1>Characters<\/h1>/);assert.doesNotMatch(html,/role="alert"/);
});
test('a failed page has a localized fallback, retry and overview action',()=>{
 const html=renderToStaticMarkup(createElement(RenderFallback,{lang:'nl',section:'Characters',onBack:()=>{},onRetry:()=>{}}));
 assert.match(html,/role="alert"/);assert.match(html,/Opnieuw proberen/);assert.match(html,/Naar overzicht/);
});
test('error boundary marks the failed render',()=>{
 assert.deepEqual(RenderBoundary.getDerivedStateFromError(),{failed:true});
});
