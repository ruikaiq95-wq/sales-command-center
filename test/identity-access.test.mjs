import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectSite} from '../lib/identity.mjs';
import {publicReader} from '../lib/public-web.mjs';
test('large regional retail HTML establishes activity from apparel metadata within a bounded limit', async () => {
  const html='<html><head><title>ALO | Sale</title><meta property="og:site_name" content="Alo Yoga"><meta name="description" content="Shop yoga wear and leggings for women and men."></head><body>Alo Yoga offers clothing for women and men, including yoga pants and accessories.<script>'+ 'x'.repeat(400000) +'</script></body></html>';
  const request=async u=>({status:200,headers:{'content-type':'text/html'},text:u.pathname==='/robots.txt'?'User-agent: *\nAllow: /':html});
  const dns=async()=>[{address:'8.8.8.8',family:4}];
  const read=publicReader({request,dns,maxBytes:4000000});
  const {identity}=await inspectSite('https://www.aloyoga.com/en-ca/',{read});
  assert.equal(identity.state,'supported');assert.equal(identity.name,'Alo Yoga');assert.match(identity.activity,/yoga wear/);
  await assert.rejects(publicReader({request,dns,maxBytes:1000})('https://www.aloyoga.com/en-ca/'),/reading limit/);
  assert.throws(()=>publicReader({maxBytes:4000001}),/Invalid/);
});
test('access refusal explains the blocker without fabricating identity or approving research', async () => {
  for (const status of [401,403,429]) {
    const url='https://www.uniqlo.com/ca/en/';
    const read=async u=>({url:u,chain:[u],status:u.endsWith('/robots.txt')?200:status,headers:{'content-type':'text/html'},text:u.endsWith('/robots.txt')?'User-agent: *\nAllow: /':''});
    const {identity}=await inspectSite(url,{read});
    assert.equal(identity.state,'unavailable');
    assert.equal(identity.approved,null);
    assert.equal(identity.name,'');
    assert.match(identity.reason,new RegExp(`HTTP ${status}`));
    assert.match(identity.reason,/before brief preparation/);
  }
});
