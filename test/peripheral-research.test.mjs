import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePage,collectEvidence} from '../lib/evidence.mjs';
import {inspectSite} from '../lib/identity.mjs';
import {channelHit,rulesBrief} from '../lib/local-brief.mjs';

const html='<html><head><title>WLMOUSE</title><meta name="description" content="WLMOUSE builds ultra-light magnesium gaming mice for players."></head><body><nav>WLMOUSE Login Software Cart</nav><main><h1>Gaming mice</h1><p>Our gaming mice and keyboards are designed for players.</p><a href="/search">Search</a><a href="/pages/bf2026">Black Friday</a><a href="/products/mouse">Gaming Mouse</a><a href="/collections/keyboard">Keyboard</a></main></body></html>';
const page=(url,text=html)=>({url,text,status:200,chain:[url],headers:{'content-type':'text/html'}});
test('peripheral identity uses actual description and collection avoids search and campaigns',async()=>{
  const read=async url=>page(url,url.endsWith('robots.txt')?'User-agent: *\nAllow: /':html);
  const {identity}=await inspectSite('https://www.wlmouse.com/',{read});
  assert.equal(identity.state,'supported');
  assert.match(identity.activity,/builds ultra-light/);
  assert.doesNotMatch(identity.activity,/Login|Cart/);
  const visited=[];
  const packet=await collectEvidence({page:page(identity.approved),allowed:()=>true,read:async url=>{visited.push(url);return page(url);}});
  assert.ok(visited.some(u=>u.includes('keyboard')));
  assert.ok(!visited.some(u=>/search|bf2026/.test(u)));
  const brief=rulesBrief(identity,packet);
  assert.ok(brief.sections[0].items.some(i=>/gaming mice/i.test(i.title)));
  assert.equal(brief.sections[5].items.length,3);
  assert.ok(brief.sections[5].items.every(i=>i.status==='missing'));
});
test('product purchase evidence survives form stripping, without treating trade carts as consumer proof',()=>{
  const p=parsePage(page('https://www.wlmouse.com/products/mouse',html.replace('</main>','<form action="/cart/add"><button>Add to cart</button></form></main>')),'web1');
  assert.ok(p.excerpts.some(t=>channelHit(t,'B2C')));
  assert.equal(channelHit('Wholesale orders: add to cart','B2C'),false);
});
