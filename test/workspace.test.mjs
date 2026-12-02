import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleBrief } from '../lib/brief.mjs';

// Exercise the real event handlers with controllable save responses to cover interleavings.
test('a delayed note save stays on its account and preserves edits typed during the request', async t => {
  const briefs = ['Alpha', 'Beta'].map(id => ({
    ...exampleBrief(), id, company: id, createdAt: '2026-11-24', updatedAt: '2026-11-24'
  }));
  briefs[0].sections[0].items[0].text += ' It sells <em>software</em> to companies.';
  briefs[0].sections[0].items.push({title:'Historical launch',text:'As of June 1, 2024, enrolment was available by invitation.',status:'verified',sources:['hs']});
  briefs[0].sources[1].published='2024-06';
  briefs[0].sources[1].title = 'HubSpot <product> & overview';
  const nodes = new Map();
  function element(selector) {
    if (!nodes.has(selector)) nodes.set(selector, {
      value: '', classList: { toggle() {} }, addEventListener() {}, setAttribute() {}, focus() {}
    });
    return nodes.get(selector);
  }
  const saves = [];
  async function fetch(path, options) {
    if (path === '/api/market-library') return { ok: false, json: async () => ({ error: 'Unavailable' }) };
    if (!options.method) return { ok: true, json: async () => briefs };
    const id = path.split('/').pop();
    const notes = JSON.parse(options.body).notes;
    await new Promise(resolve => saves.push({ id, notes, resolve }));
    return { ok: true, json: async () => ({ ...briefs.find(b => b.id === id), notes }) };
  }
  const browser = {
    document: { querySelector: element }, window: { addEventListener() {}, scrollTo() {} },
    location: { href: 'http://localhost/?brief=Alpha' }, history: { replaceState() {} },
    sessionStorage: { getItem() {} }, URL, fetch
  };
  for (const [key, value] of Object.entries(browser)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  await import('../public/app.js');
  const markup = element('#report').innerHTML;
  assert.match(markup, /<h2>AEO relevance &amp; call angle<\/h2>/);
  assert.doesNotMatch(markup, /market-card/);
  assert.match(markup, /A buyer considering a customer platform/);
  assert.match(element('#summary').innerHTML, /&lt;em&gt;software&lt;\/em&gt;/);
  assert.match(element('#sources').innerHTML, /https:\/\/www\.hubspot\.com\/products" target="_blank" rel="noopener noreferrer">HubSpot &lt;product&gt; &amp; overview/);
  assert.doesNotMatch(element('#summary').innerHTML, /<em>software/);
  assert.match(element('#sections').innerHTML,/As of June 1, 2024, enrolment was available by invitation/);
  assert.match(element('#sources').innerHTML,/Published 2024-06 · Accessed 2026-11-24/);
  function select(id) {
    element('#accounts').onclick({ target: { closest: () => ({ dataset: { id } }) } });
  }
  function edit(text) {
    element('#notes').value = text;
    element('#notes').oninput();
  }
  edit('Alpha first');
  const first = element('#save-notes').onclick();
  edit('Alpha second');
  select('Beta');
  edit('Beta private');
  const second = element('#save-notes').onclick();
  saves[0].resolve();
  await first;
  assert.equal(element('#brief-name').textContent, 'Beta');
  assert.equal(element('#notes').value, 'Beta private');
  assert.equal(element('#save-notes').disabled, true);
  saves[1].resolve();
  await second;
  assert.deepEqual(saves.map(s => [s.id, s.notes]), [['Alpha', 'Alpha first'], ['Beta', 'Beta private']]);
  select('Alpha');
  assert.equal(element('#notes').value, 'Alpha second');
  assert.equal(element('#save-notes').disabled, false);
  const third = element('#save-notes').onclick();
  edit('Alpha third');
  saves[2].resolve();
  await third;
  assert.equal(element('#notes').value, 'Alpha third');
  assert.equal(element('#save-notes').disabled, false);
});

