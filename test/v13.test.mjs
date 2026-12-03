import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {publicAddress,publicUrl,pinnedLookup,publicReader} from '../lib/public-web.mjs';
import {inspectSite,robotsAllows,validateAlignment} from '../lib/identity.mjs';
import {newRun,eventMeter,runSummary} from '../lib/telemetry.mjs';
import {runResearch} from '../lib/research.mjs';
import {validateBrief,exampleBrief} from '../lib/brief.mjs';
import {productFacts} from '../lib/metadata.mjs';
import {opportunityReport} from '../lib/opportunity-report.mjs';
import {createApp} from '../server.mjs';

const readJson=async p=>JSON.parse(await readFile(new URL(p,import.meta.url)));
const hybrid=await readJson('../examples/hybrid-equipment.json');
// Exercise the original 1.3 schema independently of the enriched offline example.
delete hybrid.competitorMap; delete hybrid.promptMap;
for (const c of Object.values(hybrid.buyerChannels)) { delete c.prep; delete c.familyEvidence; }
const mismatch=await readJson('../examples/palletry-mismatch.json');
const fixture=await readJson('./fixtures/palletry-identity-mismatch.json');
const product=await readJson('../knowledge/chatfeatured-product-knowledge.json');
const html=(name,desc)=>'<html><head><title>'+name+'</title><meta name="description" content="'+desc+'"></head><body><h1>'+name+'</h1><p>'+desc+'</p></body></html>';
function inspectMock(input,overrides={}) {
  const text=html('Palletry','Palletry provides oversized e-commerce logistics and fulfillment for retailers.');
  const read=async u=>{
    const pathname=new URL(u).pathname;
    return {url:u,chain:[u],status:200,headers:{'content-type':'text/html'},text:pathname==='/robots.txt'?'User-agent: *\nAllow: /':pathname==='/sitemap.xml'?'<urlset/>':text,...(overrides[pathname]||{})};
  };
  return inspectSite(input,{read});
}
test('public-site transport selects one validated address and rejects mixed resolution before connection',async()=>{
  for(const v of ['127.0.0.1','169.254.169.254','::1','::ffff:8.8.8.8','2001:db8::1','224.0.0.1','10.0.0.2'])assert.equal(publicAddress(v),false);
  assert.equal(publicAddress('2606:4700:4700::1111'),true);
  for(const v of ['https://127.1','http://company.internal','https://company.com:22','file://host.com/x','http://user@host.com','https://host.com/%2f'])assert.throws(()=>publicUrl(v));
  let lookups=0,requests=0;
  const reader=publicReader({dns:async()=>{lookups++;return [{family:4,address:'8.8.8.8'}];},request:async(u,pin)=>{
    requests++;pin(u.hostname,{},(err,addr)=>assert.equal(addr,'8.8.8.8'));
    return {status:200,text:'test',headers:{}};
  }});
  await reader('https://company.com/');assert.equal(lookups,1);assert.equal(requests,1);
  assert.throws(()=>pinnedLookup([{address:'8.8.8.8',family:4},{address:'127.0.0.1',family:4}]));
});
test('redirects revalidate DNS, stop on an unrelated host and bound the reading time',async()=>{
  const dns=async()=>[{family:4,address:'8.8.8.8'}];let n=0;
  const read=publicReader({dns,request:async()=>({status:302,headers:{location:'https://other.com/'},text:''})});
  assert.equal((await read('https://vendor.com/')).candidate,'https://other.com/');
  const same=publicReader({dns:async()=>++n===1?dns():[{family:4,address:'192.168.0.1'}],request:async()=>({status:301,headers:{location:'/new'}})});
  await assert.rejects(same('https://vendor.com/'),/public network/);
  const slow=publicReader({dns,timeout:5,request:()=>new Promise(r=>setTimeout(r,30))});
  await assert.rejects(slow('https://vendor.com/'),/timed out/);
});
test('identity requires name and activity and distinguishes parking, challenge, no content and canonical conflicts',async()=>{
  const good=await inspectMock(fixture.candidate);
  assert.equal(good.identity.state,'supported');assert.ok(good.checks.some(c=>c.kind==='Sitemap'));
  for(const text of [html('Palletry','This domain is for sale.'),html('Verify you are human','Checking your browser.'),'<html><title>Palletry</title>',html('Palletry','Palletry offers freight services to retailers.').replace('</head>','<link rel="canonical" href="https://unrelated.com/"></head>')]){
    assert.notEqual((await inspectMock(fixture.submitted,{'/':{text}})).identity.state,'supported');
  }
  assert.equal((await inspectMock(fixture.submitted,{'/':{status:401}})).identity.state,'unavailable');
  assert.equal((await inspectMock(fixture.submitted,{'/':{headers:{'content-type':'application/pdf'}}})).identity.state,'unavailable');
  const blocked=await inspectMock(fixture.submitted,{'/robots.txt':{text:'User-agent: *\nDisallow: /'}});
  assert.ok(blocked.checks.some(c=>c.status==='not checked'));
});
test('robots rules respect longest path, wildcard agent, explicit groups and allow ties',()=>{
  const t='User-agent: *\nDisallow: /\nUser-agent: SalesCommandCenter\nDisallow: /private*\nAllow: /private/open$\n';
  assert.equal(robotsAllows(t,'/'),true);assert.equal(robotsAllows(t,'/private/a'),false);assert.equal(robotsAllows(t,'/private/open'),true);assert.equal(robotsAllows(t,'/','other'),false);
});
test('approved logistics identity rejects wrong business, wrong prompts and unrelated competitor material',async()=>{
  const {identity}=await inspectMock(fixture.candidate),b=logistics();
  assert.doesNotThrow(()=>validateAlignment(b,identity));
  for(const text of [...fixture.wrongPrompts,...fixture.wrongCompetitors]){
    const c=structuredClone(b);c.sections[2].items[0].text=text;assert.throws(()=>validateAlignment(c,identity),/conflict/);
  }
  const wrong=structuredClone(b);wrong.sections[0].items[0].text='A marketplace for premium domain names.';assert.throws(()=>validateAlignment(wrong,identity));
});
function logistics(){
  const b=structuredClone(hybrid);b.company='Palletry';b.website=fixture.candidate;delete b.identity;delete b.websiteChecks;
  const url=fixture.candidate+'logistics';b.sources=[{id:'official',title:'Official logistics offering',url,accessed:'2026-11-24'}];
  const t='Palletry supplies oversized e-commerce logistics to retailers.';
  for(const s of b.sections)for(const i of s.items)i.sources=['official'];
  b.sections[0].items=[{title:'Offering',text:t,status:'verified',sources:['official']}];
  b.buyerChannels.B2B={status:'confirmed',buyers:['retailers'],offerings:['oversized fulfillment'],salesMotion:'quote',unknowns:[],evidence:[{sourceId:'official',claim:t}]};
  b.buyerChannels.B2C={status:'not established',buyers:[],offerings:[],salesMotion:'',unknowns:[],evidence:[]};
  return b;
}
test('usage preserves absent fields, counts independent turns once and retains partial failed-run measurements',()=>{
  const r=newRun('Deep'),record=eventMeter(r);
  assert.equal(r.input,null);
  for(const e of [{type:'thread.started'},{type:'turn.started'},{type:'item.completed',item:{type:'web_search',id:'a'}},{type:'item.completed',item:{type:'web_search',id:'a'}},{type:'turn.completed',usage:{input_tokens:10,cached_input_tokens:4,output_tokens:3,reasoning_output_tokens:1}},{type:'turn.completed',usage:{input_tokens:10}},{type:'turn.started'},{type:'turn.completed',usage:{input_tokens:7,output_tokens:2}}])record(e);
  assert.deepEqual([r.input,r.cachedInput,r.output,r.reasoning,r.searches],[17,null,5,null,1]);
  assert.equal(runSummary([r])[1].medians.input.value,17);
});
test('Codex prompt and flags respect mode, capability detection, bounded timeout and cancellation',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'scc-provider-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  for(const [mode,supported,cancel] of [['Quick',true,false],['Deep',false,true]]){
    const controller=new AbortController(),run=newRun(mode);
    function spawn(_,args) {
      assert.equal(args.includes('model_reasoning_effort="low"'),supported);
      const p=new EventEmitter();for(const k of ['stdin','stdout','stderr'])p[k]=new PassThrough();p.kill=()=>{};
      p.stdin.on('data',c=>{const s=String(c);assert.ok(s.includes('buyerChannels'));assert.ok(s.includes(mode==='Quick'?'5–8 search actions':'10–15 search actions'));assert.ok(!s.includes('private-notes')&&!s.includes('b2b-g2-51'));});
      p.stdin.on('finish',()=>{p.stdout.write('{"type":"turn.completed","usage":{"input_tokens":19}}\n');if(cancel)controller.abort();});
      return p;
    }
    await assert.rejects(runResearch('https://vendor.com',()=>{},{directory:dir,executable:'mock',spawn,mode,run,supportsEffort:supported,timeout:30,signal:controller.signal,notes:'private-notes'}),cancel?/cancelled/:/timed out/);
    assert.equal(run.requestedEffort,mode==='Deep'?'medium':'low');assert.equal(run.effort,supported?'low':null);assert.equal(run.reportedEffort,null);
    assert.equal(run.input,19);assert.equal(run.status,cancel?'cancelled':'timed out');
  }
});
test('structured hybrid report maps both channels separately and preserves cited metadata on import',()=>{
  const b=validateBrief(hybrid),r=opportunityReport(b);assert.equal(r.visible.length,2);
  for(const c of r.visible){assert.equal(c.prompts.length,3);assert.ok(c.prompts.some(p=>p.branded));assert.match(c.hypothesis.moment,new RegExp(c.offerings[0]));}
  b.promptMap=r.channels.flatMap(c=>c.prompts);assert.deepEqual(validateBrief(b).promptMap,b.promptMap);
  const bad=structuredClone(b);bad.buyerChannels.B2B.evidence[0].sourceId='unknown';assert.throws(()=>validateBrief(bad));
  const other=structuredClone(b);other.identity.approved='https://other.com';assert.throws(()=>validateBrief(other));
  for(const status of ['plausible','explicitly excluded','not established']){
    const c=structuredClone(hybrid);c.buyerChannels.B2C.status=status;assert.deepEqual(opportunityReport(validateBrief(c)).visible.map(a=>a.channel),['B2B']);
  }
  assert.equal(opportunityReport(validateBrief(mismatch)).blocked,true);assert.equal(opportunityReport(exampleBrief()).visible[0].status,'inferred');
  assert.equal(productFacts(product).length,product.length);assert.throws(()=>productFacts([...product,product[0]]));
});
test('ambiguous account requires explicit alternative confirmation, caches the approved host and uses no Codex',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'scc-job-'));let calls=0;
  const inspect=url=>inspectMock(url,url===fixture.submitted?{'/':{text:html('Palletry','Domain is for sale.')}}:{});
  const app=createApp(dir,undefined,undefined,{inspect,prepare:async()=>{calls++;return logistics();}});
  await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(async()=>{await new Promise(r=>app.close(r));await rm(dir,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+app.address().port;
  const post=async(path,data)=>(await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})).json();
  const poll=async id=>{for(let i=0;i<150;i++){const j=await(await fetch(base+'/api/research/'+id)).json();if(j.status!=='running')return j;await new Promise(r=>setTimeout(r,4));}throw Error('job timeout');};
  const {id}=await post('/api/research',{website:fixture.submitted});
  const action=(a,data={})=>post('/api/research/'+id,{action:a,...data});
  assert.equal((await poll(id)).status,'decision');assert.equal(calls,0);
  await action('check',{website:fixture.candidate});assert.equal((await poll(id)).canConfirm,true);assert.equal(calls,0);
  await action('confirm');const done=await poll(id);assert.equal(done.status,'complete',done.error);
  assert.equal(done.brief.identity.submitted,fixture.submitted);assert.equal(done.brief.identity.approved,fixture.candidate);
  const reuse=await post('/api/research',{website:fixture.candidate});assert.equal((await poll(reuse.id)).status,'reuse');assert.equal(calls,1);
  const imported=await post('/api/import',done.brief);assert.equal(imported.mode,'imported');assert.equal(imported.researchRun,undefined);
  assert.equal((await(await fetch(base+'/api/usage')).json()).runs.length,0);
});

import {reportMarkup} from '../public/report-view.js';
test('offline report exposes the proposed status and all printable channels, and withholds conflicting identity output',()=>{
  const b=validateBrief(hybrid),r=opportunityReport(b);
  const markup=reportMarkup(b,r,'B2B',null,product,()=>'',()=>'<p>Hypothesis</p>');
  assert.match(markup,/does not measure AI visibility/);assert.match(markup,/print-only/);assert.match(markup,/B2C opportunity/);assert.match(markup,/Proposed prompt/);
  const conflicting=reportMarkup(mismatch,opportunityReport(mismatch),'',null,[],()=>'',()=>{});
  assert.match(conflicting,/Identity review required/);assert.doesNotMatch(conflicting,/Priority opportunity map|0%/);
});
test('same-host redirects including www stay bounded and oversized content is declined',async()=>{
  const dns=async()=>[{family:4,address:'8.8.8.8'}];
  const redirect=publicReader({dns,request:async u=>u.hostname.startsWith('www.')?{status:200,headers:{},text:'ok'}:{status:301,headers:{location:'https://www.vendor.com/'},text:''}});
  assert.deepEqual((await redirect('https://vendor.com/')).chain,['https://vendor.com/','https://www.vendor.com/']);
  const tooBig=publicReader({dns,request:async()=>({status:200,headers:{},text:'a'.repeat(384001)})});
  await assert.rejects(tooBig('https://vendor.com/'),/limit/);
});
test('legacy trade evidence, end-user separation and foreign-site technical checks',()=>{
  const b=exampleBrief();b.sections[0].items=[{title:'Wholesale',text:'HubSpot offers a trade account program for volume quotes.',status:'verified',sources:['hs']}];
  assert.equal(opportunityReport(b).visible[0].channel,'B2B');
  const invalid=structuredClone(hybrid);invalid.buyerChannels.B2C.evidence[0].claim='Agencies use its services to reach their own consumers.';
  assert.throws(()=>validateBrief(invalid),/direct consumer/);
  const wrong=structuredClone(hybrid);wrong.websiteChecks[0].url='https://different.com';assert.throws(()=>validateBrief(wrong),/check domain/);
});
test('stale limits are withheld and invalid or missing local product knowledge leaves a usable brief',async t=>{
  const b=validateBrief(hybrid);b.productFacts=product.map(f=>({...f,reviewBy:'2026-11-25'}));
  const expired=b.productFacts.find(f=>f.type==='limits');expired.verified='2020-01-01';expired.reviewBy='2020-04-01';
  const html=reportMarkup(b,opportunityReport(b),'B2B',null,[],()=>'',()=> '');assert.match(html,/Review due/);assert.ok(!html.includes(expired.claim));
  assert.throws(()=>productFacts([{...product[0],url:'https://unknown.com'}]));
  const dir=await mkdtemp(join(tmpdir(),'scc-no-products-'));const app=createApp(dir,undefined,undefined,{productUrl:join(dir,'missing.json')});
  await new Promise(r=>app.listen(0,'127.0.0.1',r));t.after(async()=>{await new Promise(r=>app.close(r));await rm(dir,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+app.address().port;
  assert.deepEqual(await(await fetch(base+'/api/product-knowledge')).json(),[]);
  assert.ok((await fetch(base+'/api/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(exampleBrief())})).ok);
});

import {researchJobs} from '../lib/jobs.mjs';
test('ambiguous identity takes a user-supplied candidate without spending allowance and cancellation leaves no brief',async()=>{
  const calls=[],saved=[],ledger=[];
  const jobs=researchJobs({directory:'/unused-fixture',store:{read:async()=>saved,save:async b=>saved.push(b)},runs:{save:async r=>{ledger.push(structuredClone(r));}},
    catalogue:async()=>[],researcher:async(url,p,{mode})=>{calls.push(mode);return {website:fixture.candidate,source:fixture.candidate,name:'Palletry',activity:'Logistics',reason:'Synthetic candidate'};},
    inspect:url=>inspectMock(url,url===fixture.submitted?{'/':{status:503}}:{})});
  const j=jobs.start({website:fixture.submitted});
  const wait=async()=>{for(let i=0;i<80;i++){const s=jobs.get(j.id);if(s.status!=='running')return s;await new Promise(r=>setTimeout(r,2));}throw Error('fixture job pending');};
  assert.equal((await wait()).status,'decision');assert.deepEqual(calls,[]);
  assert.throws(()=>jobs.action(j.id,{action:'lookup'}));jobs.action(j.id,{action:'check',website:fixture.candidate});assert.equal((await wait()).canConfirm,true);assert.deepEqual(calls,[]);
  jobs.action(j.id,{action:'cancel'});assert.equal(jobs.get(j.id).status,'cancelled');assert.equal(saved.length,0);assert.equal(ledger.length,0);
});
