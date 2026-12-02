import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inspectSite} from '../lib/identity.mjs';
import {parseResearch} from '../lib/research.mjs';
import {validateBrief} from '../lib/brief.mjs';

test('punctuation-linked names survive identity checks on German audio pages',async()=>{
  for (const name of ['T+A','H&M']) {
    const site='https://fixture-audio.example.com/';
    const html='<title>'+name+'</title><meta name="description" content="Wir entwickeln Kopfhörer und Lautsprecher in Deutschland."><p>'+name+' entwickelt Kopfhörer und Lautsprecher in Deutschland.</p>';
    const result=await inspectSite(site,{read:async url=>({url,chain:[url],status:200,headers:{'content-type':'text/html'},text:url===site?html:''})});
    assert.equal(result.identity.state,'supported');
  }
});
test('inherit only known official offering citations before strict research validation',async()=>{
  const b=JSON.parse(await readFile(new URL('../examples/hybrid-equipment.json',import.meta.url)));
  b.competitorMap[0].sources=['cedar']; b.promptMap[0].sources=[];
  const run=()=>parseResearch(JSON.stringify(b),b.website);
  const parsed=run();assert.ok(parsed.competitorMap[0].sources.includes('trade'));assert.ok(parsed.promptMap[0].sources.includes('trade'));validateBrief(parsed);
  b.promptMap[0].sources=['invented'];assert.throws(run,/source reference/);
  b.promptMap[0].sources=[];b.competitorMap[0].sources=[];assert.throws(run,/competitor evidence/);
});
