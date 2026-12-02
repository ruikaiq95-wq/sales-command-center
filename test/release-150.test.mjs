import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {replayPacket} from '../scripts/replay-packet.mjs';
import {prepareLocal, passageMentionsLabel} from '../lib/local-brief.mjs';
import {model, modelPassages} from '../lib/ollama.mjs';
import {mentionsLabel} from '../lib/evidence.mjs';

const archive = JSON.parse(await readFile(new URL('../docs/benchmarks/windows-1.4.0.json', import.meta.url)));
async function prepare(account, draft) {
  const rejected = [];
  const {identity, packet} = replayPacket(account);
  const brief = await prepareLocal(identity, packet, {readiness: async () => ({ready: true}),
    infer: async () => ({draft, metrics: {model}}), onDiagnostic: r => rejected.push(r)});
  return {brief, rejected};
}

test('replay reproduces the recorded Rules result for every account without recollection', async () => {
  for (const a of archive.accounts) {
    const {identity, packet} = replayPacket(a);
    const b = await prepareLocal(identity, packet, {mode: 'Rules'});
    assert.deepEqual(b.sections.slice(0,5), a.versions[0].sections.slice(0,5));
    assert.equal(b.sections[5].items.length,3);
    assert.deepEqual(b.buyerChannels, a.versions[0].buyerEvidence);
    assert.deepEqual(packet.pages.map(({families, ...source}) => source), a.sources);
    assert.deepEqual(modelPassages(packet), modelPassages(structuredClone(packet)));
  }
});

test('source passages own the evidence and invalid family diagnostics stay scoped and bounded', async () => {
  const a = archive.accounts[1], {packet} = replayPacket(a);
  const passages = modelPassages(packet);
  const audio = passages.find(p => mentionsLabel(p.text, 'Music Player'));
  const {brief, rejected} = await prepare(a, {angles: [], discovery: [], families: [
    {label: 'Music Player', passageId: audio.id},
    {label: 'Headphones', passageId: audio.id},
    {label: 'Password=private-sentinel', passageId: 'bogus'},
    {label: 'a'.repeat(100), passageId: audio.id}
  ]});
  assert.equal(brief.preparation.method, 'ollama');
  const row = brief.sections[0].items.find(i => i.title === 'Music Player');
  assert.equal(row.text, audio.evidenceText);
  assert.deepEqual(row.sources, [audio.sourceId]);
  assert.deepEqual(rejected.map(r => r.check), ['label absent from selected passage','unknown passage ID','invalid label length']);
  assert.equal(rejected[0].sourceId, audio.sourceId);
  assert.equal(rejected[0].quote, audio.text);
  assert.equal(rejected[1].quote, null);
  assert.ok(!JSON.stringify(rejected).includes('private-sentinel'));
  assert.deepEqual(brief.sections[3].items, a.versions[0].sections[3].items);
  assert.ok(passageMentionsLabel('Kopfhörer\u00adverstärker', 'Kopfho\u0308rerverstärker'));
});

test('retains distinct cited questions and fills five slots from Rules when rows fail', async () => {
  const a = archive.accounts[2];
  const good = {passageId:'web1.p3',question:'Who pays you directly for the 606 shelving system?'};
  const draft = {families: [], discovery: [good, good, {passageId:'web99.p1',question:'Who pays?'}, {passageId:'web1.p2',question:'invalid'}],
    angles: [{channel:'B2B',offering:'621 Table',sourceId:'web4'}]};
  const {brief, rejected} = await prepare(a, draft);
  assert.equal(brief.preparation.method, 'ollama');
  assert.equal(brief.sections[3].items[0].text, good.question);
  assert.equal(new Set(brief.sections[3].items.map(row => row.text)).size, 5);
  assert.match(brief.preparation.detail, /Rules supplied/);
  assert.equal(rejected.length, 4);
  assert.ok(Object.values(brief.buyerChannels).every(c => c.status === 'not established'));
  assert.deepEqual(brief.sections[1], a.versions[0].sections[1]);
});

test('empty, wholly rejected and unchanged drafts save the Rules method', async () => {
  const a = archive.accounts[2];
  const family = {label:'621 Table',passageId:'web1.p5'};
  for (const draft of [
    {families: [], discovery: [], angles: []},
    {families: [null, {label:'Invisible solar panels',passageId:'web1.p1'}], discovery: [null], angles: [null]},
    {families: [family], discovery: a.versions[0].questions.map(question => ({question,passageId:'web1.p1'})), angles: []}
  ]) {
    const {brief} = await prepare(a, draft);
    assert.equal(brief.preparation.method, 'rules');
    assert.deepEqual(brief.sections.slice(0,5), a.versions[0].sections.slice(0,5));
    assert.equal(brief.sections[5].items.length,3);
  }
});

test('Alo replay rejects real 1.4 label/quote mismatches while preserving cited questions and catalogue breadth', async () => {
  const alo = archive.accounts[0];
  const passages = modelPassages(replayPacket(alo).packet);
  const observed = [
    ['Sports Bras', 'Shop the best yoga wear & accessories for yoga and working out.'],
    ['Shorts', 'TRENDING NOW New Arrivals Sweatshirts Outerwear Pants'],
    ['Shoes', 'TRENDING NOW New Arrivals Sweatshirts Outerwear Pants']
  ];
  const families = observed.map(([label, quote]) => {
    const selected = passages.find(p => p.sourceId === 'web1' && p.text.includes(quote));
    assert.ok(selected, quote);
    return {label, passageId: selected.id};
  });
  const citingShorts = passages.find(p => p.sourceId === 'web1' && mentionsLabel(p.text, 'Shorts'));
  const question = 'Which of your buyers need the most help choosing shorts?';
  const {brief, rejected} = await prepare(alo, {families, angles: [], discovery: [{passageId: citingShorts.id, question}]});
  assert.deepEqual(rejected.map(r => [r.label, r.check]), observed.map(([label]) => [label, 'label absent from selected passage']));
  assert.deepEqual(brief.sections[0], alo.versions[0].sections[0]);
  assert.equal(brief.sections[3].items[0].text, question);
  assert.equal(brief.preparation.method, 'ollama');
});

test('T+A replay ties the HV-Serie heading to its canonical excerpt when Qwen selected only the body in 1.4', async () => {
  const account = archive.accounts[1];
  const passage = modelPassages(replayPacket(account).packet).find(p => p.id === 'web2.p3');
  const quotedBody = 'Sie ist der Entwicklungsträger, aus dem alle anderen Serien abgeleitet werden. Sie ist mit Technologien ausgestattet, über die nur T+A verfügt.';
  assert.ok(passage.text.includes(quotedBody));
  assert.equal(mentionsLabel(quotedBody,'HV-Serie'), false);
  const {brief, rejected} = await prepare(account, {discovery: [], angles: [],
    families: [{label: 'HV-Serie', passageId: passage.id}]});
  assert.deepEqual(rejected, []);
  assert.equal(brief.preparation.method, 'ollama');
  const row = brief.sections[0].items.find(v => v.title === 'HV-Serie');
  assert.deepEqual(row.sources, ['web2']);
  assert.equal(row.text, account.sources[1].excerpts[2].trim());
});

test('Vitsœ replay omits the model’s unsourced E-Track label even when the passage supports the underlying component', async () => {
  const account = archive.accounts[2];
  const {brief, rejected} = await prepare(account, {discovery: [], angles: [], families: [
    {label: 'Adaptable aluminium E-Track system', passageId: 'web2.p5'}
  ]});
  assert.equal(rejected[0].sourceId, 'web2');
  assert.match(rejected[0].quote, /aluminium E-Track/);
  assert.equal(rejected[0].check, 'label absent from selected passage');
  assert.equal(brief.preparation.method, 'rules');
  assert.ok(brief.sections[0].items.every(row => row.title !== rejected[0].label));
});

test('sales questions address the prospect about its customers and keep the payer gap visible', async () => {
  const account = archive.accounts[2];
  const wrong = "Given our ethos of standing up to a world that favors 'new over better,' what specific criteria does your team use when comparing Vitsœ against other furniture suppliers in your procurement process?";
  const usable = 'What would you want an AI assistant to explain about adding shelves to the 606 system?';
  const {brief, rejected} = await prepare(account, {families: [], angles: [], discovery: [
    {passageId: 'web1.p1', question: wrong}, {passageId: 'web2.p5', question: usable}
  ]});
  assert.equal(rejected[0].check, 'question outside the AE discovery format');
  assert.equal(brief.sections[3].items[0].text,account.versions[0].questions[0]);
  assert.equal(brief.sections[3].items[3].text,usable);
  assert.equal(brief.preparation.method,'ollama');
});

test('a numeric premise needs support in the question’s selected passage', async () => {
  const a = archive.accounts[1];
  const {brief, rejected} = await prepare(a, {families: [], angles: [], discovery: [{
    passageId: 'web5.p5', question: "What would you want an AI assistant to explain about T+A's 40-year legacy in digital signal processing?"
  }]});
  assert.equal(rejected[0].check, 'number absent from selected passage');
  assert.equal(brief.preparation.method, 'rules');
  assert.deepEqual(brief.sections[3].items, a.versions[0].sections[3].items);
});
