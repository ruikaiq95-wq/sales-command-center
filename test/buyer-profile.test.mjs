import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleBrief, item, validateBrief } from '../lib/brief.mjs';
import { buyerProfile, commercialHypothesis } from '../lib/buyer-profile.mjs';

function account(...lines) {
  const brief = exampleBrief();
  brief.company = 'Northline';
  brief.website = 'https://northline.example/';
  brief.sources.push({ id: 'product', title: 'Product catalogue', url: 'https://northline.example/products', accessed: '2026-11-24' });
  brief.sections[0].items = lines.map((text, index) => item('Fact ' + (index + 1), text, 'verified', ['product']));
  return brief;
}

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

test('thin, tentative, negative, name-only and unrelated evidence cannot establish a buyer profile', () => {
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
  assert.ok(commercialHypothesis(profile).reason);
  assert.equal(buyerProfile(account('Northline does not sell to individuals.')).segment, 'Unknown');
  assert.equal(buyerProfile(account('Northline uses enterprise software internally.')).segment, 'Unknown');
  assert.equal(buyerProfile(account('Northline donates cookware to households.')).segment, 'Unknown');
  assert.equal(buyerProfile(account('Northline sells to businesses but sells footwear to households.')).segment, 'Hybrid');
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
