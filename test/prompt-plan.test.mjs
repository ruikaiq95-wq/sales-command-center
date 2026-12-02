import test from 'node:test';
import assert from 'node:assert/strict';
import {proposedPrompts} from '../lib/opportunity-report.mjs';
test('local prompts cover multiple documented product families',()=>{
 const p=proposedPrompts({company:'Example'}, {status:'confirmed',channel:'B2C',offerings:['clothing','shoes','accessories'],buyers:['shoppers'],evidence:[{citations:[{id:'s'}]}]});
 assert.equal(p.length,4);for(const family of ['clothing','shoes','accessories'])assert.ok(p.some(p=>p.offering===family));
});
