import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {runResearch} from '../lib/research.mjs';
import {inspectSite} from '../lib/identity.mjs';
import {rulesBrief,prepareLocal} from '../lib/local-brief.mjs';
import {modelStatus,model,synthesize,discoveryOpenings} from '../lib/ollama.mjs';
import {verifyCandidate} from '../lib/enrichment.mjs';
import {researchJobs} from '../lib/jobs.mjs';
import {BriefStore} from '../lib/store.mjs';
import {validateBrief} from '../lib/brief.mjs';
import {opportunityReport} from '../lib/opportunity-report.mjs';

const origin='https://millstead-fixture.example.com',alt='https://cedar-fixture.example.com';
function page(company,desc,content,nav=''){
  return '<html><head><title>'+company+'</title><meta property="og:site_name" content="'+company+'"><meta name="description" content="'+desc+'"></head><body><header>'+company+'</header><nav>'+nav+'</nav><main>'+content+'</main></body></html>';
}
const h=(name,body)=>'<h2>'+name+'</h2><p>'+body+'</p>';
const hybrid={
  '/':page('Millstead','Millstead manufactures strength equipment for facilities and households.',
    '<p>Millstead manufactures strength equipment and training benches.</p>','<a href="/trade">Trade accounts</a> <a href="/store">Residential store</a> <a href="/private">Special collection</a>'),
  '/trade':page('Millstead','Millstead offers volume quotes to facility operators.',h('Commercial strength equipment','Facility operators can request a volume quote for commercial strength equipment.')),
  '/store':page('Millstead','Millstead sells directly to individual shoppers.',h('Adjustable benches','Adjustable benches for home gym owners. Add to cart to order a bench.'))};
const retail={'/':page('Alta','Alta designs apparel and yoga equipment for consumers.','<p>Alta sells apparel and equipment to individual shoppers.</p>','<a href="/collections">Collections</a>'),
  '/collections':page('Alta','Our retail catalogue for individual shoppers.',['Leggings','Yoga equipment','Footwear','Loungewear','Accessories','Men’s clothing'].map(f=>h(f,f+' for home use. Add to cart from our official store.')).join(''))};
const service={'/':page('Cargo Cove','Cargo Cove provides oversized fulfillment services for retailers.',h('Oversized fulfillment','Cargo Cove provides oversized fulfillment for retailers. Retailers deliver these items to their own consumers.'))};
const german={'/':page('T+A','T+A entwickelt Lautsprecher und Kopfhörer in Deutschland.',h('Kopfhörer','Unsere Kopfhörer für Privatkunden sind im Fachhandel erhältlich.')+h('Lautsprecher','Wir entwickeln Lautsprecher für Privatkunden in Deutschland.'))};
function reader(pages,visits=[]) {
  return async (url,allowRedirect)=>{
    const {hostname,pathname}=new URL(url);visits.push(url);
    const text=pathname==='/robots.txt'?'User-agent: *\nDisallow: /private':pathname==='/sitemap.xml'?'<urlset/>':
      hostname===new URL(alt).hostname?page('Cedar','Cedar manufactures strength equipment for facilities.',h('Commercial strength equipment','Facility operators can request a volume quote for commercial strength equipment.')):pages[pathname];
    return {url,chain:[url],status:text?200:404,headers:{'content-type':'text/html'},text:text||''};
  };
}
async function collected(pages){
  const visits=[],site=await inspectSite(origin,{read:reader(pages,visits)});assert.equal(site.identity.state,'supported',site.identity.reason);
  return {site,packet:await site.collect(),visits};
}
function mockDraft(packet,b){
  const passageId=packet.pages[0].id+'.p1';
  const endings = ['need help choosing equipment?', 'adjustable benches before they order?', 'your commercial equipment?',
    'your training benches?', 'equipment discovery?'];
  return {families:[],angles:[],discovery:discoveryOpenings(b).map((start,i)=>({passageId,question:start+' '+endings[i]}))};
}
test('official page fixtures produce broad retail, distinct hybrid channels, B2B services and German families',async()=>{
  for(const [pages,expected] of [[retail,['B2C']],[hybrid,['B2B','B2C']],[service,['B2B']],[german,['B2C']]]){
    const {site,packet,visits}=await collected(pages);
    const b=await prepareLocal(site.identity,packet,{mode:'Rules'});
    assert.equal(b.sections[3].items.length,5);
    assert.deepEqual(opportunityReport(b).visible.map(c=>c.channel),expected);
    if(pages===retail)assert.equal(b.buyerChannels.B2C.offerings.length,6);
    if(pages===hybrid){assert.deepEqual(b.buyerChannels.B2B.offerings,['Commercial strength equipment']);assert.deepEqual(b.buyerChannels.B2C.offerings,['Adjustable benches']);}
    if(pages===german)assert.ok(b.buyerChannels.B2C.offerings.includes('Kopfhörer'));
    assert.ok(!visits.some(u=>u.endsWith('/private')));assert.ok(packet.pages.length<=6);
    assert.ok(validateBrief(b).sources.every(s=>s.excerpts.length && s.accessed));
  }
});
test('same collected pages support local model drafts and rules, with honest fallback on invalid responses',async()=>{
  const {site,packet}=await collected(hybrid),b=rulesBrief(site.identity,packet);
  const go=infer=>prepareLocal(site.identity,packet,{readiness:async()=>({ready:true}),infer});
  const draft=mockDraft(packet,b);
  const ch=b.buyerChannels.B2B, family=ch.familyEvidence[0];
  draft.angles=[{channel:'B2B',offering:family.offering,sourceId:family.sources[0],openers:['Who approves the quote?','What makes a supplier eligible?'],moment:'A facility may need to replace equipment.',mechanism:'A clearer comparison could inform the shortlist.',outcome:'Ask whether the team values better qualified inquiries.',unknown:'Who approves procurement?',question:'Which requirements decide the shortlist?'}];
  const valid=await go(async()=>({draft,metrics:{model,inputTokens:42,outputTokens:19}}));
  assert.equal(valid.preparation.method,'ollama');assert.deepEqual(valid.buyerChannels.B2B.prep.openers,draft.angles[0].openers);assert.deepEqual(valid.sources,validateBrief(b).sources);
  assert.deepEqual(valid.sections[3].items.map(q=>q.text),draft.discovery.map(q=>q.question));
  for(const invalid of [{...draft,competitorMap:[{name:'Unverified'}]},
    {angles:[],families:[{label:'Solar',passageId:'fake'}],discovery:draft.discovery.map(q=>({...q,passageId:'fake'}))},null]){
    const result=await go(async()=>({draft:invalid,metrics:{model}}));assert.equal(result.preparation.method,'rules');
  }
  const mixed=await go(async()=>({draft:{...draft,families:[{label:'Solar',passageId:'web1.p1'}]},metrics:{model}}));
  assert.equal(mixed.preparation.method,'ollama');assert.match(mixed.preparation.detail,/Omitted 1/);
  assert.deepEqual(mixed.sections[3].items,valid.sections[3].items);
  const timeout=await go(async()=>{throw Error('Local timeout.');});assert.match(timeout.preparation.detail,/timeout/);
  const missing=await prepareLocal(site.identity,packet,{readiness:async()=>({ready:false,message:'Model missing.'}),infer:()=>assert.fail()});assert.match(missing.preparation.detail,/missing/);
});
test('Ollama readiness rejects remote aliases, absent and unverified weights; synthesis sends only selected data',async()=>{
  const tag={name:model,digest:'a'.repeat(64),size:7e9},info={details:{format:'gguf'},model_info:{'general.architecture':'qwen35'}};
  const inspect=(rows,v)=>modelStatus(undefined,async path=>path==='tags'?{models:rows}:v);
  assert.equal((await inspect([tag],info)).ready,true);
  for(const [rows,v] of [[[],info],[[{...tag,remote_host:'cloud'}],info],[[tag],{...info,remote_model:'cloud'}],[[tag],{}]])assert.equal((await inspect(rows,v)).ready,false);
  const {site,packet}=await collected(hybrid);const b=rulesBrief(site.identity,packet);b.notes='private sentinel';
  const result=await synthesize(site.identity,packet,b,undefined,async(path,body)=>{
    if(path==='ps')return {models:[{name:model,size:7000,size_vram:6000}]};
    assert.equal(path,'chat');assert.equal(body.model,model);assert.equal(body.stream,false);assert.ok(body.format.required.includes('discovery'));
    assert.ok(!JSON.stringify(body).includes('private sentinel'));return {model,done:true,message:{content:JSON.stringify(mockDraft(packet,b))},prompt_eval_count:20,eval_count:8};
  });assert.equal(result.metrics.vramBytes,6000);assert.equal(result.metrics.inputTokens,20);
});
async function harness(t,provider){
  const dir=await mkdtemp(join(tmpdir(),'scc-local-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const store=new BriefStore(dir),runs=new BriefStore(dir,'runs.json'),calls=[];
  const jobs=researchJobs({store,runs,directory:dir,catalogue:async()=>[],inspect:(url,{signal})=>inspectSite(url,{signal,read:reader(hybrid)}),
    readiness:async()=>({ready:false,message:'No installed model.'}),researcher:async(...args)=>{calls.push(args);return provider?.(...args);}});
  async function poll(id){for(let i=0;i<300;i++){const j=jobs.get(id);if(j.status!=='running')return j;await new Promise(r=>setTimeout(r,2));}throw Error('Fixture timeout');}
  const b=await poll(jobs.start({website:origin}).id);assert.equal(b.status,'complete',b.error);assert.equal(b.brief.mode,'local');assert.equal(calls.length,0);
  await store.updateNotes(b.brief.id,'Private note');
  const preview=async()=>{const job=await poll(jobs.start({website:origin,gapBriefId:b.brief.id,channel:'B2B',offering:'Commercial strength equipment'}).id);
    assert.equal(job.status,'disclosure');assert.ok(!JSON.stringify(job.gap).includes('Private note'));return job;};
  return {jobs,poll,store,runs,calls,preview,brief:b.brief};
}
test('empty library uses zero cloud calls; explicit scoped discovery verifies and merges a new snapshot',async t=>{
  const x=await harness(t,async(url,p,opt)=>{
    assert.equal(opt.mode,'Competitors');assert.deepEqual(Object.keys(opt.gap).sort(),['buyers','channel','company','evidence','offering','question','website']);
    opt.run.input=77;return {candidates:[{name:'Cedar',url:alt+'/',quote:'Facility operators can request a volume quote for commercial strength equipment.'}]};
  });const j=await x.preview();assert.equal(x.calls.length,0);assert.throws(()=>x.jobs.action(j.id,{action:'run-gap'}),/allowance/);
  x.jobs.action(j.id,{action:'run-gap',useAllowance:true});
  const result=await x.poll(j.id);assert.equal(result.status,'complete',result.error);
  assert.equal(x.calls.length,1);assert.equal(result.brief.previousBriefId,x.brief.id);assert.equal(result.brief.notes,'Private note');assert.deepEqual(result.brief.competitorMap[0].overlaps,[{channel:'B2B',offerings:['Commercial strength equipment']}]);
  assert.equal((await x.runs.read())[0].input,77);assert.equal((await x.store.read()).length,2);
});
test('cancel, quota and rejected evidence preserve the original; supplied alternative URL costs no allowance',async t=>{
  let failure=true;
  const x=await harness(t,async()=>{if(failure)throw Error('Codex allowance exhausted.');return {candidates:[{name:'Different business',url:alt+'/',quote:'Missing claim'}]};});
  let j=await x.preview();x.jobs.action(j.id,{action:'cancel'});assert.equal(x.jobs.get(j.id).status,'cancelled');assert.equal(x.calls.length,0);
  for(const f of [true,false]){failure=f;j=await x.preview();x.jobs.action(j.id,{action:'run-gap',useAllowance:true});assert.equal((await x.poll(j.id)).status,'failed');assert.equal((await x.store.read()).length,1);}
  j=await x.preview();x.jobs.action(j.id,{action:'check-url',url:alt+'/'});assert.equal((await x.poll(j.id)).status,'complete');assert.equal(x.calls.length,2);
});


test('a running allowance action can be cancelled without changing the brief or its notes',async t=>{
  const x=await harness(t,async(url,progress,{signal})=>{
    await new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('Stopped')),{once:true}));
  });
  const j=await x.preview();x.jobs.action(j.id,{action:'run-gap',useAllowance:true});
  for(let i=0;i<300 && !x.calls.length;i++)await new Promise(r=>setTimeout(r,2));
  assert.equal(x.calls.length,1);x.jobs.action(j.id,{action:'cancel'});
  assert.equal((await x.poll(j.id)).status,'cancelled');assert.equal((await x.runs.read())[0].status,'cancelled');
  const rows=await x.store.read();assert.equal(rows.length,1);assert.equal(rows[0].notes,'Private note');
});
test('the scoped CLI sends the disclosed gap and accepts only a searched, structured result',async t=>{
  const x=await harness(t),j=await x.preview();const dir=await mkdtemp(join(tmpdir(),'scc-cli-gap-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  let prompt='';
  const candidate={name:'Cedar',url:alt+'/',quote:'Commercial strength equipment for facility operators.'};
  function spawn(){
    const child=new EventEmitter();for(const key of ['stdin','stdout','stderr'])child[key]=new PassThrough();
    child.kill=()=>{};child.stdin.on('data',chunk=>{prompt+=chunk;});
    child.stdin.on('finish',()=>{
      const events=[{type:'item.completed',item:{type:'web_search',id:'s1'}},{type:'item.completed',item:{type:'agent_message',text:JSON.stringify({candidates:[candidate]})}}];
      for(const e of events)child.stdout.write(JSON.stringify(e)+'\n');child.emit('close',0);
    });
    return child;
  }
  const result=await runResearch(origin,()=>{},{directory:dir,executable:'mock',mode:'Competitors',gap:j.gap,spawn,notes:'Private note'});
  assert.deepEqual(result.candidates,[candidate]);assert.deepEqual(JSON.parse(prompt.split('Selected gap: ')[1]),j.gap);
  assert.doesNotMatch(prompt,/Private note|buyerChannels|Quick: aim/);
});

test('a wholesale cart and a different retail department cannot establish consumer overlap',async()=>{
  const wholesale={'/':page('Cargo Cove','Cargo Cove supplies equipment for retailers.',h('Strength equipment','Wholesale strength equipment for retailers. Add to cart from your trade account.'))};
  const {site,packet}=await collected(wholesale),brief=rulesBrief(site.identity,packet);
  assert.equal(brief.buyerChannels.B2C.status,'not established');assert.equal(brief.buyerChannels.B2B.status,'confirmed');
  const inspect=async()=>({identity:{state:'supported',name:'Cedar'},officialPage:()=>({title:'Cedar products',excerpts:['Commercial strength equipment for retailers.','Coffee mugs for individual shoppers. Add to cart.']})});
  await assert.rejects(verifyCandidate({url:alt},{website:origin,company:'Millstead',channel:'B2C',offering:'strength equipment'},inspect),/verify/);
});
