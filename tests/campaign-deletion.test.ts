import test from 'node:test';
import assert from 'node:assert/strict';
import {deletionState} from '../src/server/campaign-deletion-rules.js';
test('free campaigns can be removed immediately',()=>assert.equal(deletionState(undefined,100),'ready'));
test('active or pending subscriptions must first be cancelled',()=>{for(const state of ['active','pending','cancelled'])assert.equal(deletionState({state,renewal_allowed:true,paid_until:0},100),'cancel-first');});
test('cancelled paid campaign waits until end of term',()=>{const b={state:'cancelled',renewal_allowed:false,paid_until:200};assert.equal(deletionState(b,100),'scheduled');assert.equal(deletionState(b,200),'ready');});
test('failed terminal checkout is eligible only with renewal off',()=>assert.equal(deletionState({state:'failed',renewal_allowed:false,paid_until:0},100),'ready'));
