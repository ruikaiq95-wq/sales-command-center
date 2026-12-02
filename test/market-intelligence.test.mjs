import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.mjs';
import { buyerProfile, commercialHypothesis } from '../lib/buyer-profile.mjs';
import { marketCards, freshness, validateMarketLibrary } from '../lib/market-intelligence.mjs';
import { exampleBrief, generateBrief, validateBrief, item } from '../lib/brief.mjs';

const library = validateMarketLibrary(JSON.parse(await readFile(new URL('../knowledge/market-signals.json', import.meta.url))));
function account(...facts) {
  const brief = generateBrief({ company: 'Northline', website: 'northline.example' });
  brief.sources.push({ id: 'product', title: 'Product catalogue', url: 'https://shop.northline.example/products', accessed: '2026-11-24' });
  brief.sections[0].items = facts.map(text => item('Company overview', text, 'verified', ['product']));
  return brief;
}

test('validated catalogue and references retain the full supplied library', () => {
  assert.equal(library.sources.length, 20);
  assert.equal(library.signals.length, 45);
  for (const [edit, error] of [
    [d => d.sources.push(d.sources[0]), /duplicate source/],
    [d => d.signals.push(d.signals[0]), /duplicate signal/],
    [d => { d.sources[0].url = 'http://example.com'; }, /HTTPS/],
    [d => { d.sources[0].url = 'about:blank'; }, /HTTPS/],
    [d => { d.signals[0].source_id = 'missing'; }, /source_id/],
    [d => { d.sources[0].limitations = ''; }, /limitations/],
    [d => { d.signals[0].qualification = ''; }, /qualification/],
    [d => { d.signals[0].claim = ' '; }, /claim/],
    [d => { d.sources[0].population = 'Unknown'; }, /population/],
    [d => { d.sources[0].sample = 0; }, /sample/],
    [d => { d.sources[0].published = '2026-13'; }, /publication/],
    [d => { d.signals[0].verified_as_of = '2026-02-30'; }, /verified_as_of/],
    [d => { d.last_reviewed = '2026'; }, /last_reviewed/]
  ]) {
    const data = structuredClone(library);
    edit(data);
    assert.throws(() => validateMarketLibrary(data), error);
  }
});

test('B2B, B2C and Hybrid buyers can be cited across one or more overview items', () => {
  const cases = [
    [exampleBrief(), 'B2B'],
    [account('Northline sells freight tracking to small and medium-sized businesses.'), 'B2B'],
    [account('Northline sells kitchen knives directly to households.'), 'B2C'],
    [account('Northline sells cookware to restaurants and households.'), 'Hybrid'],
    [account('Northline supplies ovens to restaurants.', 'Northline sells cookware directly to consumers.'), 'Hybrid'],
    [account('Northline provides checkout software for retailers to sell to consumers.'), 'B2B'],
    [account('Northline supplies industrial equipment to factories.'), 'B2B'],
    [account('Northline sells analytics software for consumer brands.'), 'B2B'],
    [account('Northline provides checkout software to direct-to-consumer retailers.'), 'B2B'],
    [account('Northline offers a platform for consumer research.'), 'Unknown'],
    [account('Northline sells personal training sessions to individual customers.'), 'B2C']
  ];
  for (const [brief, group] of cases) {
    const profile = buyerProfile(brief);
    assert.equal(profile.segment, group, brief.sections[0].items[0].text);
    assert.ok(profile.evidence.every(f => f.citations.length));
  }
});

test('thin, tentative, negative, name-only and unrelated evidence cannot select a market', () => {
  const b = account('Enterprise Software offers no information about buyers.');
  b.company = 'Enterprise Software';
  b.sections[0].items.push(item('Customers', 'Enterprise Software is based in Toronto.', 'verified', ['product']));
  b.sections[0].items.push(item('Buyers', 'It sells to families.', 'hypothesis', ['product']));
  b.sections[0].items.push(item('Self-reported', 'It serves retail customers.', 'provided', ['product']));
  b.sections[0].items.push(item('Unknown', 'It might sell directly to households.', 'verified', ['product']));
  b.sections[0].items.push(item('External vendor', 'The competitor sells apparel to shoppers.', 'verified', ['cf']));
  b.sections[1].items = [item('Competitor', 'The competitor sells software to businesses.', 'verified', ['product'])];
  const profile = buyerProfile(b);
  assert.equal(profile.segment, 'Unknown');
  assert.deepEqual(marketCards(library, profile), []);
  assert.ok(commercialHypothesis(profile).reason);
  assert.equal(buyerProfile(account('Northline does not sell to individuals.')).segment, 'Unknown');
  assert.equal(buyerProfile(account('Northline uses enterprise software internally.')).segment, 'Unknown');
  assert.equal(buyerProfile(account('Northline donates cookware to households.')).segment, 'Unknown');
  assert.equal(buyerProfile(account('Northline sells to businesses but sells footwear to households.')).segment, 'Hybrid');
});

test('cards prefer applicable discovery and a separate counterpoint, with independent alternates', () => {
  const profile = buyerProfile(exampleBrief());
  const initial = marketCards(library, profile);
  assert.deepEqual(initial.map(c => c.signal.id), ['b2b-g2-51', 'b2b-gartner-69']);
  assert.ok(initial[1].signal.is_counterpoint);
  const choices = [];
  const seen = new Set();
  for (let n = 0; n < 12; n++) {
    const [a, b] = marketCards(library, profile, '', choices);
    assert.notEqual(a.source.id, b.source.id);
    assert.equal(b.signal.id, initial[1].signal.id);
    assert.ok([a, b].every(c => c.signal.segment !== 'B2C' && c.source.id !== 'adobe-retail-2026'));
    seen.add(a.source.id);
    choices[0] = a.alternate;
  }
  assert.ok(seen.size > 2);
  const switched = marketCards(library, profile, '', [initial[0].alternate]);
  const changed = marketCards(library, profile, '', [switched[0].source.id, switched[1].alternate]);
  assert.equal(changed[0].source.id, initial[0].alternate);
  assert.notEqual(changed[1].source.id, changed[0].source.id);
});

test('retail, services, industrial, hybrid and manual selections respect study populations', () => {
  const consumer = buyerProfile(account('Northline sells cookware to households through an online store.'));
  const retail = marketCards(library, consumer);
  assert.equal(retail.length, 2);
  assert.ok(retail.every(c => c.signal.segment === 'B2C'));
  assert.ok(retail[1].signal.is_counterpoint);
  const service = buyerProfile(account('Northline provides personal training to individuals.'));
  const industrial = buyerProfile(account('Northline supplies industrial equipment to factories.'));
  for (const profile of [service, industrial]) {
    for (const c of marketCards(library, profile)) assert.ok(!['adobe-retail-2026', 'g2-2026', 'usermaven-2026', 'hubspot-aeo-2026'].includes(c.source.id));
  }
  const mixed = buyerProfile(account('Northline offers enterprise SaaS to companies.', 'Northline sells cookware to households.'));
  assert.deepEqual(marketCards(library, mixed).map(c => c.segment), ['B2B', 'B2C']);
  const unknown = buyerProfile(account('Northline was founded in May.'));
  assert.ok(marketCards(library, unknown, 'B2C').every(c => c.source.id === 'gartner-search-2026'));
  assert.ok(commercialHypothesis(unknown).reason);
  assert.deepEqual(marketCards({ ...library, signals: [] }, mixed), []);
});

test('conditional denominators and unpublished counts retain their supplied meanings', () => {
  const card = marketCards(library, buyerProfile(account('Northline sells cookware to households through an online store.')))[0];
  assert.match(card.signal.claim, /surveyed US consumers/);
  assert.equal(card.source.sample, null);
  assert.match(card.source.method, /subgroup/);
  const filtered = { ...library, signals: library.signals.filter(s => s.id === 'b2b-semrush-41') };
  const [subset] = marketCards(filtered, buyerProfile(exampleBrief()));
  assert.match(subset.signal.qualification, /519 respondents already using AI for work/);
});

test('publication age and the 180-day review clock respect partial dates and month ends', () => {
  const signal = library.signals[0], source = library.sources[0];
  const at = (date, published = source.published) => freshness(library, signal, { ...source, published }, new Date(date));
  assert.deepEqual(at('2026-11-24'), { oldPublication: true, reviewDue: false });
  assert.deepEqual(at('2026-11-24', '2026'), { oldPublication: false, reviewDue: false });
  assert.equal(at('2026-07-29', '2026-01').oldPublication, false);
  assert.equal(at('2026-07-30', '2026-01').oldPublication, true);
  assert.equal(at('2027-05-22').reviewDue, false);
  assert.equal(at('2027-05-23').reviewDue, true);
});

test('commercial hypotheses quote the offer, ask one question and keep attribution unknown', () => {
  const b = account('Northline sells enamel cookware directly to households.');
  const before = structuredClone(b);
  const consumer = commercialHypothesis(buyerProfile(b));
  assert.match(consumer.moment, /considering enamel cookware might/);
  assert.match(consumer.outcome, /could/);
  assert.match(consumer.unknown, /Whether shoppers/);
  assert.match(consumer.question, /\?$/);
  const business = commercialHypothesis(buyerProfile(exampleBrief()));
  assert.match(business.moment, /considering a customer platform might/);
  assert.match(business.outcome, /shortlist/);
  assert.equal(commercialHypothesis(buyerProfile(account('Northline sells to businesses.'))).facts, undefined);
  assert.deepEqual(b, before);
  assert.equal(commercialHypothesis(buyerProfile(validateBrief(b))).moment, consumer.moment);
});

test('v1 saved library and notes open unchanged even if the catalogue fails validation', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'sales-legacy-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const b = { ...exampleBrief(), id: 'legacy-example', notes: 'Prior prep note', createdAt: '2026-11-23', updatedAt: '2026-11-23' };
  const saved = JSON.stringify([b]);
  await writeFile(join(dir, 'briefs.json'), saved);
  const path = join(dir, 'invalid-market.json');
  await writeFile(path, '{}');
  const app = createApp(dir, undefined, path);
  await new Promise((resolve, reject) => { app.on('error', reject); app.listen(0, '127.0.0.1', resolve); });
  t.after(() => new Promise(resolve => app.close(resolve)));
  const base = 'http://127.0.0.1:' + app.address().port;
  assert.equal((await fetch(base + '/api/market-library')).status, 503);
  const records = await (await fetch(base + '/api/briefs')).json();
  assert.deepEqual(records[0], b);
  assert.equal(await readFile(join(dir, 'briefs.json'), 'utf8'), saved);
  assert.equal(buyerProfile(records[0]).segment, 'B2B');
});
