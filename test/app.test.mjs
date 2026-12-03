import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateBrief, exampleBrief, validateBrief, website } from '../lib/brief.mjs';
import { BriefStore } from '../lib/store.mjs';
import { createApp } from '../server.mjs';
import http from 'node:http';

test('offline preparation makes no prospect facts or measured audit claims', () => {
  const brief = generateBrief({ company: 'Example Labs', website: 'example.com', context: 'Software for local retailers' });
  assert.equal(brief.website, 'https://example.com/');
  assert.equal(brief.sections.length, 6);
  assert.equal(brief.sections[3].items.length, 5);
  assert.ok(brief.sections[3].items[0].text.includes('local retailers'));
  assert.equal(brief.sections[0].items.filter(i => i.status === 'verified').length, 0);
  assert.ok(brief.sections[1].items.every(i => i.status === 'missing'));
  assert.doesNotThrow(() => validateBrief(brief));
});
test('example uses citations and distinguishes competitor hypotheses', () => {
  const b = validateBrief(exampleBrief());
  assert.equal(b.sources.length, 4);
  assert.ok(b.sections[1].items.every(i => i.status === 'hypothesis' && i.sources.length === 2));
});
test('invalid URLs, unsupported schema, uncited facts and broken citations rejected', () => {
  for (const value of ['javascript:alert(1)', 'https://user:secret@example.com', 'file:///tmp/test', 'not-a-url']) assert.throws(() => website(value));
  assert.throws(() => validateBrief({ schemaVersion: 2 }));
  const b = exampleBrief(); b.sections[0].items[0].sources = []; assert.throws(() => validateBrief(b), /require sources/);
  b.sections[0].items[0].sources = ['unknown']; assert.throws(() => validateBrief(b), /reference a source/);
  const c = exampleBrief(); c.sections[3].items.pop(); assert.throws(() => validateBrief(c), /five questions/);
  const d = exampleBrief(); d.sources.push(d.sources[0]); assert.throws(() => validateBrief(d), /unique/);
});
test('store preserves concurrent records and fails safely on corrupt data', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sales-store-'));
  try {
    const s = new BriefStore(dir);
    await Promise.all(Array.from({ length: 12 }, (_, n) => s.save({ id: String(n) })));
    assert.equal((await new BriefStore(dir).read()).length, 12);
    await writeFile(join(dir, 'briefs.json'), 'corrupt');
    await assert.rejects(() => s.save({ id: 'new' }), /not been overwritten/);
    assert.equal(await readFile(join(dir, 'briefs.json'), 'utf8'), 'corrupt');
  } finally { await rm(dir, { recursive: true }); }
});
test('HTTP create, notes, restart, import, errors and origin protection', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'sales-http-'));
  let server;
  async function start() { server = createApp(dir); await new Promise(r => server.listen(0, '127.0.0.1', r)); return `http://127.0.0.1:${server.address().port}`; }
  async function stop() { await new Promise(r => server.close(r)); }
  const post = (base, path, data, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data) });
  try {
    let base = await start();
    for (const path of ['/', '/app.js', '/style.css']) assert.equal((await fetch(base + path)).status, 200);
    assert.equal((await fetch(base + '/data/briefs.json')).status, 404);
    const response = await post(base, '/api/import', generateBrief({ company: '<img src=x onerror=alert(1)>', website: 'example.com' }));
    assert.equal(response.status, 201); const b = await response.json();
    assert.equal((await post(base, `/api/notes/${b.id}`, { notes: 'Call with VP Marketing' })).status, 200);
    await stop(); base = await start();
    const saved = await (await fetch(base + '/api/briefs')).json(); assert.equal(saved.length, 1); assert.equal(saved[0].notes, 'Call with VP Marketing');
    const imported = await post(base, '/api/import', exampleBrief()); assert.equal(imported.status, 201); assert.equal((await imported.json()).mode, 'imported');
    assert.equal((await post(base, '/api/generate', { company: 'Test', website: 'example.com' })).status, 404);
    assert.equal((await post(base, '/api/example', {})).status, 404);
    assert.equal((await post(base, '/api/import', {})).status, 400);
    assert.equal((await post(base, '/api/import', {}, { Origin: 'https://evil.example' })).status, 403);
    const hostileHost = await new Promise((resolve, reject) => { http.get(base, { headers: { Host: 'evil.example' } }, response => { response.resume(); resolve(response.statusCode); }).on('error', reject); });
    assert.equal(hostileHost, 403);
    assert.equal((await post(base, '/api/notes/missing', { notes: 'test' })).status, 404);
    assert.equal((await post(base, `/api/notes/${b.id}`, { notes: 'x'.repeat(20001) })).status, 400);
    assert.equal((await post(base, '/api/import', { data: 'x'.repeat(300001) })).status, 413);
    assert.equal((await post(base, `/api/delete/${b.id}`, {})).status, 200);
    assert.equal((await post(base, `/api/delete/${b.id}`, {})).status, 404);
    assert.equal((await (await fetch(base + '/api/briefs')).json()).length, 1);
  } finally { if (server?.listening) await stop(); await rm(dir, { recursive: true }); }
});
