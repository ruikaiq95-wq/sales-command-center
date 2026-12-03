import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
const project=fileURLToPath(new URL('../',import.meta.url));
const {createApp}=await import(pathToFileURL(join(project,'server.mjs')));
const {exampleBrief}=await import(pathToFileURL(join(project,'lib/brief.mjs')));
const hybrid=JSON.parse(await readFile(join(project,'examples/hybrid-equipment.json')));
const base=await mkdtemp(join(tmpdir(),'sales-center-browser-'));
const hubspotFile=join(base,'hubspot-fixture.json');
await writeFile(hubspotFile,JSON.stringify(exampleBrief()));
const evidence=process.env.SCC_QA_OUTPUT||base;
const requests=[],visits=[];
const inspect=async(url)=>{
  visits.push(url);
  const identity={...hybrid.identity,approved:url,submitted:url,resolved:url,evidence:[{url,title:'QA product facts',excerpt:'Strength equipment'}]};
  if(url.includes('wrong'))Object.assign(identity,{approved:null,state:'uncertain',reason:'No supported business activity.'});
  return {identity,checks:[],collect:async()=>({pages:[],gaps:[]})};
};
const cloud=[];
const app=createApp(join(base,'data'),async(...args)=>{cloud.push(args);throw Error('Unexpected cloud call');},undefined,{inspect,readiness:async()=>({ready:false,message:'Rules ready for the offline walkthrough.'}),prepare:async(identity,packet,{onProgress})=>{
  const url=identity.approved;
  requests.push(url);onProgress('Checking fixture sources');
  await new Promise(r=>setTimeout(r,110));

  const b=structuredClone(hybrid);b.website=url;b.sources=b.sources.map(s=>new URL(s.url).hostname==='ridgefield.example'?{...s,url:new URL(new URL(s.url).pathname,url).href}:s);delete b.identity;b.preparation={method:'rules',detail:'Rules selected.',elapsedMs:4};return b;
}});
await new Promise((resolve, reject) => { app.on('error', reject); app.listen(0, '127.0.0.1', resolve); });
const url = 'http://127.0.0.1:' + app.address().port;
function browserExecutable() {
  if (process.env.SCC_CHROME) return process.env.SCC_CHROME;
  if (process.platform === 'darwin') return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (process.platform !== 'win32') return 'google-chrome';
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const candidates = roots.flatMap(root => [
    join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
  ]);
  const executable = candidates.find(existsSync);
  if (!executable) throw Error('Set SCC_CHROME to the full path of the installed Chrome or Edge executable.');
  return executable;
}
const chrome = spawn(browserExecutable(), [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--use-mock-keychain',
  '--disable-sync', '--disable-background-networking', '--remote-debugging-address=127.0.0.1',
  '--remote-debugging-port=0', '--user-data-dir=' + join(base, 'profile'), 'about:blank'
], { stdio: 'ignore' });
let ws;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, label, timeoutMs = 12000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const value = await fn();
    if (value) return value;
    await sleep(75);
  }
  throw new Error('Timed out: ' + label);
}

try {
  const port = await until(async () => {
    try { return (await readFile(join(base, 'profile/DevToolsActivePort'), 'utf8')).split('\n')[0]; } catch { return null; }
  }, 'isolated headless Chrome startup');
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const replies = new Map(), errors = [];
  let id = 0;
  ws.onmessage = event => {
    const response = JSON.parse(event.data);
    if (response.method === 'Runtime.exceptionThrown') errors.push(response.params.exceptionDetails.text);
    if (response.id) {
      const reply = replies.get(response.id);
      replies.delete(response.id);
      if (response.error) reply.reject(new Error(response.error.message));
      else reply.resolve(response.result);
    }
  };
  function cmd(method, params = {}) {
    return new Promise((resolve, reject) => {
      replies.set(++id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const r = await cmd('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const wait = (expression, label) => until(() => evaluate(expression), label);
  async function screenshot(name) {
    const { data } = await cmd('Page.captureScreenshot', { format: 'png' });
    await writeFile(join(evidence, name), Buffer.from(data, 'base64'));
  }
  await cmd('Page.enable');
  await cmd('Runtime.enable');
  await cmd('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: base });
  const size=width=>cmd('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});
  await size(1440);
  async function importFixture(filePath, titlePrefix, label) {
    const {root}=await cmd('DOM.getDocument');
    const {nodeId}=await cmd('DOM.querySelector',{nodeId:root.nodeId,selector:'#import-file'});
    await cmd('DOM.setFileInputFiles',{nodeId,files:[filePath]});
    await wait(`document.title.startsWith(${JSON.stringify(titlePrefix)})`, label);
  }
  await cmd('Page.navigate',{url});await wait("document.querySelector('#accounts .empty-list')",'empty library');
  assert.equal(await evaluate("document.querySelectorAll('#example,[data-example],#copy-hubspot').length"),0);
  await click('#model-check');await wait("document.querySelector('#model-state').textContent.includes('Rules ready')",'model readiness');
  await importFixture(hubspotFile,'HubSpot','HubSpot fixture');
  assert.equal(await evaluate("document.querySelector('#brief').dataset.view"),'summary');
  assert.ok(await evaluate("document.querySelector('#summary').checkVisibility() && document.querySelector('#summary').textContent.includes('How ChatFeatured wins here')"));
  await screenshot('pre-call-summary.png');
  await click('#view-report');await wait("document.querySelector('#report').checkVisibility()",'report');
  assert.ok(await evaluate("document.querySelector('#report').textContent.includes('does not measure AI visibility')"));
  await click('#view-full');assert.equal(await evaluate("document.querySelectorAll('#sections>section').length"),6);
  await screenshot('full-research.png');
  await click('#new');await importFixture(join(project,'examples/lodge-retail.json'),'Lodge','Lodge fixture');
  assert.ok(await evaluate("document.querySelector('#report .channel.B2C')!==null"));
  await click('#new');await importFixture(join(project,'examples/hybrid-equipment.json'),'Ridgefield','hybrid fixture');
  await click('#view-report');
  await click('#report [data-channel=B2C]');
  assert.ok(await evaluate("document.querySelector('#report .selected').textContent.includes('Birch Home Fitness') && !document.querySelector('#report .selected').textContent.includes('Cedar Facility Supply')"));
  assert.ok(await evaluate("document.querySelector('#report .selected').textContent.includes('Product page audit')"));
  await click('#report [data-channel=B2B]');
  assert.ok(await evaluate("document.querySelector('#report .selected').textContent.includes('Cedar Facility Supply')"));
  assert.equal(await evaluate("document.querySelectorAll('[data-test-prompt],#observation-form,#observations').length"),0);
  await click('#view-summary');
  const bookmark=await evaluate('location.href');
  await evaluate("const note=document.querySelector('#notes');note.value='Demo note';note.dispatchEvent(new Event('input'))");await click('#save-notes');
  await wait("document.querySelector('#notes-state').textContent.includes('Saved with')",'note saved');
  await click('#view-report');
  await evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>window.qaClipboard=t,readText:async()=>window.qaClipboard}})");
  await click('#report .report-channel.selected [data-copy]');
  assert.equal(await evaluate('navigator.clipboard.readText()'),await evaluate("document.querySelector('#report .report-channel.selected [data-copy]').dataset.copy"));
  await evaluate("document.querySelector('#message').hidden=true");
  await evaluate('window.scrollTo(0,0)');await sleep(100);await screenshot('opportunity-report.png');
  await click('#report [data-channel=B2C]');
  assert.equal(await evaluate("document.querySelector('#report .report-channel.selected h2').textContent"),'B2C opportunity');
  await evaluate("document.querySelector('#report .channel-bar').scrollIntoView()");await screenshot('hybrid-channels.png');
  for(const width of [1440,1024,768,375]) {
    await size(width);
    for(const tab of ['summary','report','full']){await click('#view-'+tab);assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'overflow '+width+' '+tab);}
  }
  await click('#view-report');await evaluate('window.scrollTo(0,0)');await screenshot('mobile-report.png');
  await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',windowsVirtualKeyCode:9});
  assert.ok(await evaluate("document.activeElement!==document.body"));
  await size(1024);await cmd('Emulation.setEmulatedMedia',{media:'print'});
  assert.equal(await evaluate("[...document.querySelectorAll('#report .report-channel')].filter(el=>el.checkVisibility()).length"),2);
  await evaluate('window.scrollTo(0,0)');await screenshot('print-preview.png');
  const pdf=Buffer.from((await cmd('Page.printToPDF')).data,'base64');assert.ok(pdf.subarray(0,4).equals(Buffer.from('%PDF')));await writeFile(join(base,'hybrid-report.pdf'),pdf);
  await cmd('Emulation.setEmulatedMedia',{media:'screen'});
  assert.equal(requests.length,0);assert.equal(visits.length,0);
  await click('#export');
  const file=await until(async()=>(await readdir(base)).find(f=>f.endsWith('-brief.json')),'export');
  const exported=JSON.parse(await readFile(join(base,file)));assert.equal(exported.notes,'Demo note');assert.ok(exported.buyerChannels.B2C);assert.equal(exported.viewChannel,'B2C');
  const {root}=await cmd('DOM.getDocument');const {nodeId}=await cmd('DOM.querySelector',{nodeId:root.nodeId,selector:'#import-file'});
  await cmd('DOM.setFileInputFiles',{nodeId,files:[join(base,file)]});await wait("document.querySelector('#brief-meta').textContent.includes('Imported brief')",'import');
  await cmd('Page.navigate',{url:bookmark});await wait("document.querySelector('#notes')?.value==='Demo note'",'bookmark');
  assert.equal(requests.length,0);assert.equal(visits.length,0);
  await click('#new');await importFixture(join(project,'examples/palletry-mismatch.json'),'Palletry','mismatch fixture');
  await click('#view-report');assert.ok(await evaluate("document.querySelector('#report').textContent.includes('Identity review required')&&!document.querySelector('#report .prompt-row')"));
  await click('#new');await evaluate("document.querySelector('#website').value='wrong-company.com'");await click('#generate');
  await wait("document.querySelector('#candidate-url')",'identity gate');assert.equal(requests.length,0);
  await evaluate("document.querySelector('#candidate-url').value='ridgefield-demo.com'");await click('[data-job=check]');
  await wait("document.querySelector('[data-job=confirm]')",'candidate confirmation');assert.equal(requests.length,0);
  await click('[data-job=confirm]');await wait("document.querySelector('#brief-meta').textContent.includes('Local research')",'completed research');
  assert.equal(requests.length,1);
  assert.equal(cloud.length,0);
  await click('#new');await evaluate("document.querySelector('#website').value='ridgefield-demo.com'");await click('#generate');
  await wait("document.querySelector('[data-job=saved]')",'saved reuse');await click('[data-job=saved]');assert.equal(requests.length,1);
  await click('#new');await click('#usage-refresh');await wait("document.querySelector('#usage-results').textContent.includes('Antigravity Deep Audit') && document.querySelector('#usage-results').textContent.includes('Rules (Local) · 1 run')",'fixture usage');
  await cmd('Page.navigate',{url:bookmark});await wait("document.querySelector('#notes')?.value==='Demo note'",'final saved note');
  await click('#view-report');await size(1440);
  const lowContrast=await evaluate(`(()=>{
    const rgb=s=>s.match(/[\\d.]+/g)?.map(Number);
    const lum=c=>c.slice(0,3).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((v,n,i)=>v+n*[.2126,.7152,.0722][i],0);
    const fails=[];
    for(const el of document.body.querySelectorAll('*')){
      if(!el.checkVisibility()||!Array.from(el.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))continue;
      const st=getComputedStyle(el);let parent=el,col;
      while(parent){const c=rgb(getComputedStyle(parent).backgroundColor);if(c&&c[3]!==0){col=c;break;}parent=parent.parentElement;}
      const a=lum(rgb(st.color)),b=lum(col||[255,255,255]),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      const size=parseFloat(st.fontSize),min=size>=24||(size>=18.66&&parseInt(st.fontWeight)>=700)?3:4.5;
      if(ratio+.01<min)fails.push([el.tagName,el.className,el.textContent.slice(0,30),ratio.toFixed(2)]);
    }
    return fails;
  })()`);
  assert.deepEqual(lowContrast,[],'visible report text contrast');
  assert.deepEqual(errors,[]);assert.equal(cloud.length,0);
  if (process.argv.includes('--local-replay')) {
    const {replayPacket} = await import('./replay-packet.mjs');
    const {modelStatus, generationTimeoutMs} = await import('../lib/ollama.mjs');
    const status = await modelStatus();
    assert.ok(status.ready, status.message);
    const archive = JSON.parse(await readFile(join(project,'docs','benchmarks','windows-1.4.0.json')));
    const {identity, packet} = replayPacket(archive.accounts[0]);
    const localData = join(base,'local-replay-data');
    let cloudCalls = 0;
    const replayApp = createApp(localData, () => { cloudCalls++; throw Error('Unexpected Codex call'); }, undefined, {
      inspect: async submitted => {
        assert.equal(submitted, identity.approved);
        return {identity, checks: [], collect: async () => structuredClone(packet)};
      }
    });
    try {
      await new Promise((resolve, reject) => { replayApp.once('error', reject); replayApp.listen(0, '127.0.0.1', resolve); });
      const replayUrl = 'http://127.0.0.1:' + replayApp.address().port;
      await cmd('Page.navigate', {url: replayUrl});
      await wait("document.querySelector('#accounts .empty-list')", 'empty replay library');
      await click('input[name=mode][value=Rules]');
      await evaluate("document.querySelector('#website').value=" + JSON.stringify(identity.approved));
      await click('#generate');
      await wait("document.querySelector('#brief-name').textContent==='Alo Yoga' && document.querySelector('#brief-meta').textContent.includes('Rules')", 'saved Rules brief');
      const original = await evaluate('location.href');
      await evaluate("const note=document.querySelector('#notes');note.value='Replay verification';note.dispatchEvent(new Event('input'))");
      await click('#save-notes');
      await wait("document.querySelector('#notes-state').textContent.includes('Saved with')", 'saved replay note');
      await cmd('Page.navigate', {url: original});
      await wait("document.querySelector('#notes')?.value==='Replay verification'", 'reopened original note');
      await evaluate("document.querySelector('#again-mode').value='Local AI'");
      await click('#research');
      await until(async () => {
        const href = await evaluate('location.href');
        if (href !== original && href.includes('brief=')) return true;
        const message = await evaluate("document.querySelector('#message')?.textContent");
        if (message && !await evaluate("document.querySelector('#research-progress').checkVisibility()")) throw Error(message);
        return false;
      }, 'saved Local AI refresh', generationTimeoutMs + 20000);
      const refreshed = await evaluate('location.href');
      const saved = JSON.parse(await readFile(join(localData,'briefs.json')));
      const ai = saved.find(b => refreshed.endsWith(b.id));
      assert.equal(ai?.preparation?.method, 'ollama', ai?.preparation?.detail);
      assert.equal(ai.sections[3].items.length, 5);
      assert.equal(saved.length, 2);
      assert.equal(cloudCalls, 0);
      await cmd('Page.navigate', {url: refreshed});
      await wait("document.querySelector('#brief-meta')?.textContent.includes('qwen3.5:9b')", 'reopened Local AI result');
      await cmd('Page.navigate', {url: original});
      await wait("document.querySelector('#notes')?.value==='Replay verification'", 'original note after refresh');
      await writeFile(join(evidence, 'validated-alo-brief.json'), JSON.stringify(ai, null, 2) + '\n');
      console.log('Real Qwen refresh passed on ' + process.platform + '. Reopened both saved briefs, verified the original note and recorded zero Codex calls.');
    } finally {
      replayApp.closeAllConnections();
      await new Promise(resolve => replayApp.close(resolve));
    }
  }
  console.log('Visual evidence in '+evidence);
  console.log('Chrome passed: four examples, three views, hybrid switches, 1440/1024/768/375 widths, all-channel print PDF, offline actions, notes, bookmarks, export/import, keyboard, identity correction, local readiness, scoped disclosure and cancellation, saved reuse and usage.');
} finally {
  ws?.close();chrome.kill();app.closeAllConnections();await new Promise(r=>app.close(r));
}
