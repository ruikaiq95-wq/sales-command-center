import test from 'node:test';
import assert from 'node:assert/strict';
import {cp, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {validateBrief} from '../lib/brief.mjs';
import {parseResearch, effortAvailable} from '../lib/research.mjs';
import {researchJobs} from '../lib/jobs.mjs';
import {opportunityReport, demoCapability} from '../lib/opportunity-report.mjs';
import {runSummary} from '../lib/telemetry.mjs';
import {createApp} from '../server.mjs';
import {reportMarkup, sourceDetails} from '../public/report-view.js';

const json = async path => JSON.parse(await readFile(new URL(path,import.meta.url)));
const alo = await json('./fixtures/alo-catalogue.json');
const hybrid = await json('../examples/hybrid-equipment.json');
const products = await json('../knowledge/chatfeatured-product-knowledge.json');
const asBrief = data => parseResearch(JSON.stringify(data),data.website);
const markup = b => reportMarkup(b,opportunityReport(b),'B2C',null,products,()=>'',()=>'');

test('one local preparation job keeps the synthetic Alo inventory and scopes Manduka to equipment',async () => {
  const saved = [], calls = [];
  const identity = {state:'supported', name:alo.company, activity:alo.sections[0].items[0].text, approved:alo.website,
    submitted:alo.website, resolved:alo.website, checkedAt:'2026-11-24', reason:'Synthetic official catalogue',
    evidence:[{title:'Catalogue',url:alo.website,excerpt:'Yoga apparel and equipment.'}],candidates:[]};
  const jobs = researchJobs({directory:'/unused-fixture',store:{read:async()=>saved,save:async b=>saved.push(b)},
    runs:{save:async()=>{}},catalogue:async()=>products,inspect:async()=>({identity,checks:[],collect:async()=>({pages:[],gaps:[]})}),
    prepare:async (identity,packet,{mode})=>{
      calls.push(mode);
      const raw=structuredClone(alo);
      raw.sources.push({id:'publisher',title:'Dated publisher fact',url:products[0].url,accessed:'2026-11-25'});
      return asBrief(raw);
    }});
  const {id} = jobs.start({website:alo.website});
  for(let i=0;i<50 && jobs.get(id).status==='running';i++) await new Promise(r=>setTimeout(r,2));
  assert.equal(jobs.get(id).status,'complete',jobs.get(id).error);
  const brief = validateBrief(JSON.parse(JSON.stringify(saved[0])));
  const channel = opportunityReport(brief).visible[0];
  assert.equal(brief.sources.find(s=>s.id==='publisher').accessed,products[0].verified);
  assert.equal(channel.offerings.length,7);
  assert.deepEqual(channel.competitors.map(r=>r.name),['lululemon','Vuori','Manduka']);
  assert.deepEqual(channel.competitors[2].overlaps,[{channel:'B2C',offerings:['yoga equipment']}]);
  assert.equal(channel.prompts.length,5);
  assert.ok(channel.prompts.some(p=>p.stage==='Category discovery' && /yoga and lifestyle/.test(p.text)));
  assert.equal(new Set(channel.prompts.slice(1).map(p=>p.offering)).size,4);
  assert.deepEqual(calls,['Local AI']);
  const reordered=structuredClone(brief); reordered.buyerChannels.B2C.offerings.reverse();
  assert.deepEqual(opportunityReport(reordered).visible[0].prompts,channel.prompts);
});

test('unsupported, duplicate and overfocused plans produce bounded local feedback',()=>{
  const b=structuredClone(alo);
  b.competitorMap=b.competitorMap.slice(2);
  let c=opportunityReport(asBrief(b)).visible[0];
  assert.match(c.warnings.join(' '),/One overlap/);
  const sample=c.prompts.find(p=>p.families.length===1);
  b.promptMap=['What should I check first?','How do these options compare?','What sizes could fit me?'].map(text=>({...sample,text}));
  b.promptMap.push({...b.promptMap[0]});
  c=opportunityReport(asBrief(b)).visible[0];
  assert.equal(c.prompts.length,3);
  assert.match(c.warnings.join(' '),/concentrate on one family/);
  const invalid=structuredClone(b);
  invalid.competitorMap[0].overlaps[0].offerings=['unsupported'];
  assert.throws(()=>asBrief(invalid));
  invalid.competitorMap[0].overlaps[0].offerings=['yoga equipment'];
  invalid.competitorMap[0].sources=['gear'];
  assert.throws(()=>asBrief(invalid),/competitor evidence/);
  b.promptMap.push({...sample,text:'Should I choose Manduka for this category?',branded:true,competitor:'Manduka'});
  c=opportunityReport(asBrief(b)).visible[0];
  assert.ok(!c.prompts.some(p=>p.text.includes('Manduka')));
  assert.match(c.warnings.join(' '),/brand comparison/);
  const unsupported={...sample,text:'Should I choose Manduka equipment?',branded:true,competitor:'Manduka',offering:'yoga equipment',families:['yoga equipment'],sources:['gear']};
  b.promptMap=[unsupported];
  assert.ok(!opportunityReport(asBrief(b)).visible[0].prompts.some(p=>p.text===unsupported.text));
  b.promptMap[0].sources.push('manduka');
  assert.equal(opportunityReport(asBrief(b)).visible[0].prompts[0].text,unsupported.text);
  b.buyerChannels.B2C.offerings=['yoga equipment'];
  b.buyerChannels.B2C.familyEvidence=b.buyerChannels.B2C.familyEvidence.filter(f=>f.offering==='yoga equipment');
  assert.doesNotMatch(opportunityReport(asBrief(b)).visible[0].warnings.join(' '),/concentrate/);
});

test('optional commercial preparations use sourced fields or a labelled local fallback',()=>{
  const b=asBrief(hybrid), [trade,retail]=opportunityReport(b).visible;
  for(const key of ['opening','unknowns','hypothesis','lead','competitors','sources'])assert.notDeepEqual(trade[key],retail[key]);
  for(const c of [trade,retail]){
    assert.equal(c.opening.length,2);
    assert.equal(c.preparationLabel,'Research hypothesis');
    assert.ok(c.hypothesis.mechanism && c.hypothesis.outcome);
    assert.equal(c.lead.text,c.prep.demoPrompt);
    assert.deepEqual(c.sources,c.prep.sources);
  }
  b.buyerChannels.B2B.prep.sources=['shop'];
  const fallback=opportunityReport(validateBrief(b)).visible[0];
  assert.match(fallback.preparationLabel,/Locally derived/);
  assert.notEqual(fallback.hypothesis.moment,trade.hypothesis.moment);
  const amb=structuredClone(alo);
  amb.buyerChannels.B2B={status:'plausible',buyers:[],offerings:[],salesMotion:'',evidence:[],unknowns:['Can studios purchase at trade pricing?']};
  assert.match(markup(asBrief(amb)),/Can studios purchase at trade pricing/);
  assert.deepEqual(opportunityReport(asBrief(amb)).visible.map(c=>c.channel),['B2C']);
});

test('opportunity chooses a dated capability by buying question and withholds stale or absent evidence',()=>{
  const [trade,retail]=opportunityReport(validateBrief(hybrid)).visible;
  const match = (p,f=products)=>demoCapability(p,f,[],'2026-11-25');
  assert.equal(match(trade.lead).fact.id,'monitor');
  assert.equal(match(retail.lead).fact.id,'shopping');
  assert.equal(match({...trade.lead,text:'Which cited sources inform this decision?'}).fact.id,'sources');
  assert.equal(match(retail.lead,products.map(f=>({...f,reviewBy:'2026-11-01'}))),null);
  assert.equal(match(retail.lead,[]),null);
  assert.equal(match(retail.lead,products.map(f=>({...f,verified:'2027-01-01'}))),null);
});

test('source details and period-specific prose survive live parsing and JSON round trips',()=>{
  const b=structuredClone(alo);
  const fact='The footwear line launched in June 2025.';
  b.sections[0].items[0].text=fact;
  Object.assign(b.sources[0],{publisher:'Catalogue publisher',published:'2025-06',scope:'Launch announcement'});
  const imported=validateBrief(JSON.parse(JSON.stringify(asBrief(b))));
  assert.equal(imported.sections[0].items[0].text,fact);
  assert.equal(sourceDetails(imported.sources[0]),'Catalogue publisher · Published 2025-06 · Accessed 2026-11-24 · Launch announcement');
  assert.deepEqual(imported.buyerChannels.B2C.familyEvidence,b.buyerChannels.B2C.familyEvidence);
});

test('Deep allows 12 evidenced prompts and unsupported CLI settings stay unconfigured',()=>{
  const b=structuredClone(alo);
  const c=opportunityReport(asBrief(b)).visible[0];
  b.promptMap=Array.from({length:12},(_,i)=>({...c.prompts[i%5],text:'Which criteria matter for use case '+i+'?'}));
  assert.equal(asBrief(b).promptMap.length,12);
  b.promptMap.push({...b.promptMap[0]});
  assert.throws(()=>asBrief(b),/metadata list/);
  assert.equal(effortAvailable('codex-cli 0.172.0','--config <key=value>'),true);
  assert.equal(effortAvailable('codex-cli 0.999.0','--config <key=value>'),false);
  assert.equal(effortAvailable('codex-cli 0.999.0','--config model_reasoning_effort'),true);
  assert.equal(effortAvailable('codex-cli 0.172.0','no configurable options'),false);
  assert.equal(runSummary([{mode:'Quick',scope:'prompt-test',input:900},{mode:'Prompt test',input:500}])[0].count,0);
});

test('historical observations survive import, note save, backup, restart and reimport without affecting reports',async t=>{
  const base=await mkdtemp(join(tmpdir(),'scc-archive-'));
  let app, url, calls=0;
  t.after(async()=>{if(app?.listening)await new Promise(r=>app.close(r));await rm(base,{recursive:true,force:true});});
  async function start(folder) {
    app=createApp(folder,async()=>{calls++;throw Error('Unexpected research');});
    await new Promise(r=>app.listen(0,'127.0.0.1',r));
    url='http://127.0.0.1:'+app.address().port;
  }
  const post=(path,data)=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const dir=join(base,'original');
  await start(dir);
  const row={id:'archived',observedAt:'2026-11-24T18:00:00Z',channel:'B2C',branded:false,prompt:'Historical buyer prompt?',engine:'Codex CLI',model:'',locale:'',settings:'',
    response:'Archive-only response sentinel',status:'completed',reviewed:false,mention:'unknown',recommendation:'unknown',citations:[],competitorMentions:[],competitorRecommendations:[],revision:1};
  const b=await (await post('/api/import',{...hybrid,observations:[row],viewChannel:'B2C'})).json();
  assert.deepEqual(b.observations,[row]);
  assert.equal(b.viewChannel,'B2C');
  for(const action of ['add','edit','delete'])assert.equal((await post('/api/observations/'+b.id,{action,id:row.id,row})).status,404);
  assert.equal((await post('/api/test-prompt/'+b.id,{index:0})).status,404);
  for(const path of ['/observation-view.js','/lib/observations.mjs','/lib/prompt-runner.mjs']) assert.equal((await fetch(url+path)).status,404);
  assert.equal((await post('/api/import',{...hybrid,observations:[{...row,citations:['file:///private']}]})).status,400);
  assert.equal((await post('/api/notes/'+b.id,{notes:'Synthetic backup note'})).status,200);
  await new Promise(r=>app.close(r));
  const ledger=[{mode:'Prompt test',status:'complete',input:333},{mode:'Identity',status:'running',input:null}];
  await writeFile(join(dir,'research-runs.json'),JSON.stringify(ledger));
  const restored=join(base,'restored');
  await cp(dir,restored,{recursive:true});
  await start(restored);
  const [saved]=await (await fetch(url+'/api/briefs')).json();
  assert.equal(saved.id,b.id);assert.equal(saved.notes,'Synthetic backup note');
  assert.deepEqual(saved.observations,[row]);
  const exported=JSON.parse(JSON.stringify(saved));
  const again=await(await post('/api/import',exported)).json();
  assert.notEqual(again.id,saved.id);
  assert.deepEqual(again.observations,[row]);
  assert.deepEqual(again.buyerChannels,saved.buyerChannels);
  assert.deepEqual(again.competitorMap,saved.competitorMap);
  const clean={...saved};delete clean.observations;
  assert.equal(markup(saved),markup(clean));
  assert.doesNotMatch(markup(saved),/Archive-only response|Run this prompt|Not measured/i);
  const usage=await(await fetch(url+'/api/usage')).json();
  assert.deepEqual(usage.runs,[ledger[0],{...ledger[1],status:'interrupted'}]);
  assert.ok(usage.summary.filter(s=>s.mode!=='Identity').every(s=>s.count===0));
  assert.equal(calls,0);
});

