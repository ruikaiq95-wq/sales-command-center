import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runResearch, parseResearch, researchUrl } from '../lib/research.mjs';
import { exampleBrief } from '../lib/brief.mjs';
import { createApp } from '../server.mjs';

const unknownChannel={status:'not established',buyers:[],offerings:[],salesMotion:'',evidence:[],unknowns:[]};
const inspect=async url=>({checks:[],collect:async()=>({pages:[],gaps:[]}),identity:{state:'supported',name:'HubSpot',activity:'Customer service software',submitted:url,resolved:url,approved:url,canonical:null,checkedAt:'2026-11-24',reason:'Fixture offering and name',evidence:[{url,title:'Fixture',excerpt:'HubSpot customer software'}],candidates:[]}});
test('URL-only research rejects private addresses and query strings', () => {
  assert.equal(researchUrl('pipedrive.com'), 'https://pipedrive.com/');
  for (const u of ['http://127.0.0.1', 'https://service.local', 'https://example.com?token=secret', 'https://user:secret@example.com', 'https://example.com:8000']) assert.throws(() => researchUrl(u));
});
test('research result requires correct identity', () => {
  assert.equal(parseResearch(JSON.stringify(exampleBrief()), 'https://hubspot.com').mode, 'live');
  assert.throws(() => parseResearch(JSON.stringify(exampleBrief()), 'https://pipedrive.com'), /different company/);
});
test('adapter uses stdin, structured events and actionable errors', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'research-adapter-'));
  try {
    const progress = [];
    function spawn(exe, args, options) {
      assert.equal(options.shell, false); assert.ok(args.includes('read-only')); assert.ok(args.includes('web_search="live"'));
      const p = new EventEmitter(); p.stdin = new PassThrough(); p.stdout = new PassThrough(); p.stderr = new PassThrough(); p.kill = () => {};
      p.stdin.on('data', chunk => assert.ok(chunk.toString().includes('https://hubspot.com/')));
      p.stdin.on('finish', () => { p.stdout.write(JSON.stringify({ type: 'thread.started' }) + '\n'); p.stdout.write(JSON.stringify({ type: 'item.completed', item: { type: 'web_search' } }) + '\n'); p.stdout.write(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: JSON.stringify(exampleBrief()) } }) + '\n'); p.emit('close', 0); });
      return p;
    }
    const b = await runResearch('https://hubspot.com', t => progress.push(t), { directory: dir, spawn, executable: 'mock' });
    assert.equal(b.company, 'HubSpot'); assert.equal(b.mode, 'live'); assert.ok(progress.length >= 3);
    function broken() { const p = new EventEmitter(); p.stdin = new PassThrough(); p.stdout = new PassThrough(); p.stderr = new PassThrough(); p.kill = () => {}; p.stdin.on('finish', () => { p.stderr.write('401 authentication required'); p.emit('close', 1); }); return p; }
    await assert.rejects(runResearch('https://hubspot.com', () => {}, { directory: dir, spawn: broken, executable: 'mock' }), /Sign in/);
  } finally { await rm(dir, { recursive: true }); }
});
test('URL-only HTTP job polls, saves and prevents duplicate active runs', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'research-job-')); let complete;
  const app = createApp(dir, undefined,undefined,{inspect,prepare:async (identity,packet,{onProgress}) => { assert.equal(identity.approved, 'https://hubspot.com/'); onProgress('Checking sources'); return new Promise(resolve => { complete = () => { const b = exampleBrief(); b.mode = 'live'; b.buyerChannels={B2B:unknownChannel,B2C:unknownChannel}; resolve(b); }; }); }});
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.address().port}`;
  const submit = () => fetch(base + '/api/research', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ website: 'hubspot.com' }) });
  try {
    const r = await submit(); assert.equal(r.status, 202); const job = await r.json(); assert.equal((await submit()).status, 409);
    assert.equal((await (await fetch(`${base}/api/research/${job.id}`)).json()).status, 'running'); while(!complete)await new Promise(r=>setTimeout(r,2)); complete();
    let result;
    for (let i = 0; i < 100; i++) { result = await (await fetch(`${base}/api/research/${job.id}`)).json(); if (result.status === 'complete') break; await new Promise(r => setTimeout(r, 10)); }
    assert.equal(result.status, 'complete'); assert.equal(result.brief.mode, 'local');
    const saved = await (await fetch(base + '/api/briefs')).json(); assert.equal(saved[0].id, result.brief.id);
  } finally { await new Promise(r => app.close(r)); await rm(dir, { recursive: true }); }
});

test('research failures do not save mock briefs and allow a retry', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'research-failure-'));
  const app = createApp(dir,undefined,undefined,{inspect,prepare:async()=>{throw Error('Fixture preparation failed.');}});
  await new Promise(r => app.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.address().port}`;
  try {
    for (let i = 0; i < 2; i++) {
      const response = await fetch(base + '/api/research', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ website: 'hubspot.com' }) });
      assert.equal(response.status, 202);
      const job = await response.json();
      let status; for(let i=0;i<200;i++){status=await (await fetch(base+'/api/research/'+job.id)).json();if(status.status!=='running')break;await new Promise(r=>setTimeout(r,5));}
      assert.equal(status.status, 'failed'); assert.match(status.error, /Fixture preparation failed/);
    }
    assert.deepEqual(await (await fetch(base + '/api/briefs')).json(), []);
  } finally { await new Promise(r => app.close(r)); await rm(dir, { recursive: true }); }
});

test('live status requires a completed search and handles an unterminated UTF-8 final event', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'research-events-'));
  const example = exampleBrief();
  example.company = 'Café CRM';
  function spawnEvent(search) {
    return () => {
      const p = new EventEmitter();
      p.stdin = new PassThrough();
      p.stdout = new PassThrough();
      p.stderr = new PassThrough();
      p.stdin.on('finish', () => {
        p.stdout.write(JSON.stringify(search) + '\n');
        const final = Buffer.from(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: JSON.stringify(example) } }));
        const split = final.indexOf(Buffer.from('é')) + 1;
        p.stdout.write(final.subarray(0, split));
        p.stdout.write(final.subarray(split));
        p.emit('close', 0);
      });
      return p;
    };
  }
  const run = event => runResearch(example.website, () => {}, { directory: dir, executable: 'mock', spawn: spawnEvent(event) });
  try {
    await assert.rejects(run({ type: 'item.started', item: { type: 'web_search' } }), /did not perform web research/);
    await assert.rejects(run({ type: 'item.completed', item: { type: 'web_search', status: 'failed' } }), /did not perform web research/);
    assert.equal((await run({ type: 'item.completed', item: { type: 'web_search' } })).company, 'Café CRM');
  } finally { await rm(dir, { recursive: true }); }
});

