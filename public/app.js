import {summaryMarkup,parseDeepAudit,evidenceChart} from './report-view.js';
import {opportunityReport} from '../lib/opportunity-report.mjs';
import {escape,sourceLink,identityInfo,promptList,runDetails,reportMarkup,competitorTable,sourceDetails,promptNote} from './report-view.js';
import { commercialHypothesis } from '../lib/buyer-profile.mjs';

const $ = selector => document.querySelector(selector);
const modeLabels = { local:'Local research', live: 'Live research', offline: 'Offline worksheet', example: 'Offline example', imported: 'Imported brief' };
const evidenceLabels = { verified: 'Source cited', hypothesis: 'Hypothesis', missing: 'Unknown', provided: 'Supplied context' };
const drafts = new Map();
const saving = new Set();
let productLibrary=[];
const selectedChannels=new Map();
let activeJob=null;
function selectedFor(b,r) {
  const preferred = selectedChannels.get(b.id) || b.viewChannel;
  return r.visible.find(c => c.channel === preferred)?.channel || r.visible[0]?.channel || '';
}
let records = [], current = null, researching = false, viewRevision = 0;

function message(text, error = false) {
  $('#message').textContent = text;
  $('#message').hidden = !text;
  $('#message').classList.toggle('error', error);
}

async function api(path, data) {
  let response;
  try {
    response = await fetch(path, data === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    });
  } catch {
    throw new Error('Cannot reach the local app. Open the launcher in File Explorer, keep its window open, then refresh this page.');
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The local app could not complete the request.');
  return result;
}

function accountList() {
  const term = $('#search').value.trim().toLowerCase();
  $('#count').textContent = records.length;
  const matches = records.filter(b => `${b.company} ${b.website}`.toLowerCase().includes(term));
  $('#accounts').innerHTML = matches.map(b => {
    const deepTag = b.deepAudit?.status === 'complete' ? ' · Deep' : b.deepAudit?.status === 'running' ? ' · Deep…' : '';
    return `<button class="account" aria-current="${b.id === current?.id}" data-id="${escape(b.id)}">${escape(b.company)}<span>${escape(modeLabels[b.mode] || 'Research')}${deepTag} · ${new Date(b.createdAt).toLocaleDateString()}</span></button>`;
  }).join('')
    || `<p class="empty-list">${term ? 'No matching accounts.' : 'Your saved briefs will appear here.'}</p>`;
}

function claimMarkup(item, brief, includeTitle) {
  const links = item.sources.map(id => brief.sources.find(source => source.id === id))
    .filter(Boolean).map(source => sourceLink(source.url, 'Source'));
  return `<article class="claim">${includeTitle ? `<h3>${escape(item.title)}</h3>` : ''}<p>${escape(item.text)}</p>
    <div class="claim-meta"><span class="badge ${escape(item.status)}">${escape(evidenceLabels[item.status])}</span>${links.join(' ')}</div></article>`;
}

function factMarkup(fact) {
  const links = fact.citations.map(s => sourceLink(s.url, 'Source')).join(' · ');
  return `<p class="grounding">“${escape(fact.quote)}” <span class="fact-source">${links}</span></p>`;
}

function hypothesisMarkup(profile,channel) {
  const h = channel?.hypothesis || commercialHypothesis(profile);
  return `<section class="panel commercial-hypothesis"><h2>Commercial Hypothesis</h2>
    <p class="hypothesis-label">${h.reason ? 'Insufficient evidence' : escape(channel?.preparationLabel || 'Hypothesis to test in discovery')}</p>
    ${h.reason ? `<p>${escape(h.reason)}</p>` : h.facts.map(factMarkup).join('') +
      `<dl><dt>Buyer research moment</dt><dd>${escape(h.moment)}</dd>
      ${h.mechanism ? '<dt>How discovery could affect the decision</dt><dd>'+escape(h.mechanism)+'</dd>' : ''}
      <dt>Possible outcome</dt><dd>${escape(h.outcome)}</dd>
      <dt>Still unknown</dt><dd>${escape(h.unknown)}</dd></dl>`}
    <p class="study-question">${escape(h.question)}</p></section>`;
}

function renderPrep(brief) {
  const report=opportunityReport(brief), selected=selectedFor(brief,report);
  renderFull(brief,report,selected);
  $('#report-context').textContent=[selected && 'Selected channel · '+selected, brief.identity?.activity, 'Research evidence '+(report.researchDate || 'undated')].filter(Boolean).join(' · ');
  $('#report').innerHTML=reportMarkup(brief,report,selected,null,Array.isArray(productLibrary)?productLibrary:[],null,hypothesisMarkup);
  if(report.blocked){
    $('#full-prompts').innerHTML='<details class="panel"><summary>Research details</summary>'+runDetails(brief)+'</details>';return;
  }
  $('#full-prompts').innerHTML='<section class="panel"><h2>Proposed buyer prompts</h2><p>'+escape(promptNote)+'</p>'+report.visible.map(c=>'<h3>'+c.channel+'</h3>'+promptList(brief,c)).join('')+'</section><details class="panel"><summary>Research details</summary>'+runDetails(brief)+'</details>';
}

function renderFull(brief,report,selected) {
  const chartBlock = '<div class="panel chart-panel">' + evidenceChart(brief) + '</div>';
  $('#sections').innerHTML = chartBlock + brief.sections.map((section,index) => {
    const map = index === 1 && brief.competitorMap?.length ? '<h3>Competitive context · '+escape(selected)+'</h3>' + competitorTable(brief,report.visible.find(c=>c.channel===selected)?.competitors || []) : '';
    return '<section class="panel"><h2>' + escape(section.title) + '</h2>' + map + section.items.map(item => claimMarkup(item,brief,true)).join('') + '</section>';
  }).join('');
  if(brief.identity&&brief.identity.state!=='supported')$('#sections').innerHTML='<section class="panel review-warning"><h2>Research withheld pending identity review</h2>'+identityInfo(brief)+'</section>';
  $('#sources').innerHTML = brief.sources.length?'<table><thead><tr><th>Evidence source</th><th>Date and scope</th></tr></thead><tbody>'+brief.sources.map(v=>'<tr><td>'+sourceLink(v.url,v.title)+(v.excerpts?.length?'<details><summary>Source excerpts</summary>'+v.excerpts.map(t=>'<p>'+escape(t)+'</p>').join('')+'</details>':'')+'</td><td>'+escape(sourceDetails(v))+' · '+(brief.productFacts?.some(f=>f.url===v.url)?'Cached product documentation':'Account research')+'</td></tr>').join('')+'</tbody></table>':'<p>No external sources supplied.</p>';
}

let deepPollTimer = null;
function stopDeepPoll() { if (deepPollTimer) { clearInterval(deepPollTimer); deepPollTimer = null; } }
function pollDeepAudit(briefId) {
  stopDeepPoll();
  deepPollTimer = setInterval(async () => {
    if (!current || current.id !== briefId) { stopDeepPoll(); return; }
    try {
      const freshList = await api('/api/briefs');
      const updated = freshList.find(b => b.id === briefId);
      if (!updated) { stopDeepPoll(); return; }
      records = freshList;
      if (updated.deepAudit?.status === 'complete') {
        current = updated;
        renderPrep(updated);
        $('#summary').innerHTML = summaryMarkup(updated);
        accountList();
        message('Deep Audit complete — AEO Opportunity Report and all views updated.');
        stopDeepPoll();
      }
    } catch { /* Keep polling quietly. */ }
  }, 5000);
}

function selectTab(tab='summary') {
  for(const v of ['summary','report','full']){
    $('#'+v).hidden=v!==tab;
    $('#view-'+v).setAttribute('aria-pressed',String(v===tab));
  }
  $('#brief').setAttribute('data-view',tab);
  $('#view-kicker').textContent={summary:'Pre-call summary',full:'Evidence & sources',report:'AEO Opportunity Report'}[tab];
  $('#report-context').hidden=tab!=='report';
  window.scrollTo(0,0);
}

function openDeepTeardown(pillarSlug = '') {
  selectTab('report');
  const root = $('#deep-teardown');
  if (!root) return;
  let target = root;
  if (pillarSlug) {
    const exact = root.querySelector(`[data-pillar="${pillarSlug}"]`);
    if (exact) {
      target = exact;
    } else {
      const token = pillarSlug.split('-')[0];
      const fuzzy = [...root.querySelectorAll('[data-pillar]')].find(el => el.dataset.pillar.includes(token));
      if (fuzzy) target = fuzzy;
    }
  }
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target.classList.remove('jump-flash');
  void target.offsetWidth;
  target.classList.add('jump-flash');
  setTimeout(() => target.classList.remove('jump-flash'), 1800);
}

function noteStatus() {
  if (!current) return;
  const pending = saving.has(current.id);
  $('#save-notes').disabled = pending || !drafts.has(current.id);
  $('#notes-state').textContent = pending ? 'Saving…' : drafts.has(current.id) ? 'Unsaved edits in this tab.' : 'Saved with this brief.';
}

function setAddress(id) {
  const url = new URL(location.href);
  if (id) url.searchParams.set('brief', id);
  else url.searchParams.delete('brief');
  history.replaceState(null, '', url);
}

function showBrief(brief) {
  current = brief;
  $('#library-toggle').setAttribute('aria-expanded', 'false');
  viewRevision++;
  setAddress(brief.id);
  document.title = brief.company + ' · Sales Command Center';
  $('#welcome').hidden = true;
  $('#brief').hidden = false;
  message('');
  $('#brief-name').textContent = brief.company;
  $('#brief-meta').innerHTML = `${sourceLink(brief.website, new URL(brief.website).hostname)} · ${escape(modeLabels[brief.mode] || 'Research')}${brief.preparation ? ' · '+(brief.preparation.method==='ollama'?escape(brief.preparation.model):'Rules') : ''} · Saved ${new Date(brief.createdAt).toLocaleDateString()}`;
  const banners = {
    local: brief.preparation?.detail || 'Prepared on this computer.',
    live: 'Live research supplied the citations. Check important claims against the linked pages before your call.',
    offline: 'Prepared offline from supplied context. Prospect facts still need research.',
    example: 'Dated public-source example for practice. Source access dates appear in Evidence & sources.',
    imported: 'Imported from a file. The app checked the structure and citation references.'
  };
  const synthetic=brief.identity?.reason?.toLowerCase().includes('synthetic')||brief.website.includes('ridgefield.example');
  $('#brief-banner').textContent=synthetic?'Synthetic example for demonstration. Company evidence and website checks are fixtures.':(brief.preparation?.detail || banners[brief.mode] || '');
  renderPrep(brief);
  $('#summary').innerHTML=summaryMarkup(brief);
  if (brief.deepAudit?.status === 'running') pollDeepAudit(brief.id);
  else stopDeepPoll();
  selectTab('summary');
  $('#notes').value = drafts.get(brief.id) ?? brief.notes;
  noteStatus();
  accountList();
  window.scrollTo(0, 0);
}

function showIntake() {
  current = null;
  viewRevision++;
  setAddress(null);
  document.title = 'Sales Command Center';
  $('#welcome').hidden = false;
  $('#brief').hidden = true;
  message('');
  accountList();
  $('#website').focus();
}

async function addBrief(endpoint, data) {
  const previousView = viewRevision;
  const brief = await api(endpoint, data);
  records.unshift(brief);
  if (previousView === viewRevision) showBrief(brief);
  else accountList();
  message('Brief added to your saved library.');
}

async function guarded(button, action) {
  button.disabled = true;
  try { await action(); } catch (error) { message(error.message, true); }
  finally { button.disabled = false; }
}

function researchStatus(active) {
  researching = active;
  $('#generate').disabled = active;
  $('#research').disabled = active;
  $('#research-progress').hidden = !active;
}

async function trackResearch(id, initialView) {
  while (true) {
    const job = await api('/api/research/' + encodeURIComponent(id));
    $('#research-stage').textContent = job.progress;
    if(job.status==='disclosure'){
      $('#job-decision').hidden=false;
      $('#job-decision').innerHTML='<h3>Competitor evidence for '+escape(job.gap.offering)+'</h3><p>Supply a competitor product URL to check it locally, or authorize a Codex search. The search uses your Codex allowance and sends these account details.</p><pre class="gap-payload">'+escape(JSON.stringify(job.gap,null,2))+'</pre><label>Official competitor product URL <input id="alternative-url" type="url"></label><button data-job="check-url">Check URL locally</button><button data-job="run-gap">Use Codex allowance to find competitors</button>';
      return;
    }
    if(['decision','reuse'].includes(job.status)){
      $('#job-decision').hidden=false;
      const d=job.candidate;
      $('#job-decision').innerHTML=job.status==='reuse'?'<p>'+escape(job.saved.company)+' · '+escape(job.saved.date)+' · '+escape(job.saved.mode)+'</p><button data-job="saved" data-id="'+escape(job.saved.id)+'">Open saved brief</button><button data-job="again">Start new dated research</button>':
        '<p>'+escape(d.name||'Identity unavailable')+' · '+escape(d.activity||'Activity unknown')+'</p><p>'+escape(d.reason)+'</p>'+
        d.evidence.map(e=>sourceLink(e.url,e.title)).join(' ')+
        (job.canConfirm?'<p>'+sourceLink(d.approved,d.approved)+'</p><button data-job="confirm">Confirm this business and research</button>':'')+
        '<label>Candidate official URL <input id="candidate-url" value="'+escape(d.candidates[0]||'')+'"></label><button data-job="check">Check candidate website</button>';
      return;
    }
    if (job.status === 'failed'||job.status==='cancelled') {
      sessionStorage.removeItem('research-job');
      throw new Error(job.error||'Research cancelled.');
    }
    if (job.status === 'complete') {
      records = [job.brief, ...records.filter(b => b.id !== job.brief.id)];
      sessionStorage.removeItem('research-job');
      if (viewRevision === initialView && (!current || !drafts.has(current.id))) showBrief(job.brief);
      else accountList();
      message('Research complete. ' + job.brief.company + ' is in your saved library.');
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
}

async function startResearch(url, resumeId = null, extra={}) {
  if (researching) return;
  const initialView = viewRevision;
  researchStatus(true);
  message('');
  $('#research-account').textContent = url ? 'Preparing ' + url : 'Reconnecting to research';
  $('#research-stage').textContent = 'Checking research status…';
  try {
    $('#job-decision').hidden=true;
    const id = resumeId || (await api('/api/research', {website:url,mode:document.querySelector('input[name=mode]:checked')?.value||'Local AI',...extra})).id;
    activeJob=id;
    sessionStorage.setItem('research-job', id);
    await trackResearch(id, initialView);
  } catch (error) {
    if (error.message.includes('session expired')) sessionStorage.removeItem('research-job');
    message(error.message, true);
  } finally {
    researching=false;
    if($('#job-decision').hidden){researchStatus(false);activeJob=null;}
  }
}

$('#create-form').addEventListener('submit', event => {
  event.preventDefault();
  const context = $('#inbound-context')?.value.trim() || '';
  startResearch($('#website').value.trim(), null, context ? {context} : {});
});
$('#research').onclick=()=>startResearch(current.website,null,{force:true,mode:$('#again-mode').value});
$('#recheck').onclick=()=>startResearch(current.website,null,{recheckId:current.id});
$('#cancel-job').onclick=async()=>{if(activeJob){try{await api('/api/research/'+activeJob,{action:'cancel'});if(!researching){activeJob=null;sessionStorage.removeItem('research-job');researchStatus(false);message('Research cancelled.');}}catch(e){message(e.message,true);}}};
$('#job-decision').onclick=async event=>{
  const button=event.target.closest('[data-job]');if(!button||!activeJob)return;
  await guarded(button,async()=>{
    const action=button.dataset.job;
    if(action==='saved'){
      await api('/api/research/'+activeJob,{action:'cancel'});sessionStorage.removeItem('research-job');researchStatus(false);activeJob=null;
      if(!records.some(b=>b.id===button.dataset.id))records=await api('/api/briefs');
      const saved=records.find(b=>b.id===button.dataset.id);if(!saved)throw Error('The saved brief is no longer in the library.');showBrief(saved);return;
    }
    await api('/api/research/'+activeJob,{action,website:$('#candidate-url')?.value,url:$('#alternative-url')?.value,useAllowance:action==='run-gap'});await startResearch('',activeJob);
  });
};
$('#model-check').onclick=e=>guarded(e.currentTarget,async()=>{
  const state=await api('/api/local-model');$('#model-state').textContent=state.message;
});
$('#welcome').onclick=event=>{const b=event.target.closest('[data-example]');if(b)guarded(b,()=>addBrief('/api/example',{example:b.dataset.example}));};
$('#example').onclick = event => guarded(event.currentTarget, () => addBrief('/api/example', {}));
$('#new').onclick = showIntake;
$('#accounts').onclick = event => {
  const button = event.target.closest('[data-id]');
  if (button) showBrief(records.find(b => b.id === button.dataset.id));
};
$('#library-toggle').onclick = event => {
  const button = event.currentTarget;
  button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'));
};
$('#search').oninput = accountList;
$('#view-report').onclick=()=>selectTab('report');
$('#view-summary').onclick=()=>selectTab('summary');
$('#view-full').onclick = () => selectTab('full');

async function reportAction(event){
  if(event.target.closest('[data-copy-deep]')){
    try{await navigator.clipboard.writeText(current?.deepAudit?.markdown || '');message('Full Deep Audit Markdown copied.');}
    catch{message('Clipboard unavailable.',true);}
    return;
  }
  if(event.target.closest('[data-site-check]')){startResearch(current.website,null,{recheckId:current.id});return;}
  if(event.target.closest('[data-correct]')){const suggested=current.identity?.candidates[0]||'';showIntake();$('#website').value=suggested;$('#website').focus();return;}
  const channel=event.target.closest('[data-channel]'),copy=event.target.closest('[data-copy]');
  if(channel){selectedChannels.set(current.id,channel.dataset.channel);renderPrep(current);$('#report [data-channel="'+channel.dataset.channel+'"]')?.focus();}
  if(copy){try{await navigator.clipboard.writeText(copy.dataset.copy);message('Prompt copied.');}catch{message('Select the prompt text and copy it with your keyboard.',true);}}
}
$('#report').onclick=reportAction;$('#full-prompts').onclick=reportAction;
$('#summary').onclick = event => {
  const jump = event.target.closest('[data-jump-pillar]');
  if (jump) { openDeepTeardown(jump.dataset.jumpPillar); return; }
  if (event.target.closest('[data-open-deep]')) openDeepTeardown();
};

$('#notes').oninput = () => {
  const value = $('#notes').value;
  if (value === current.notes && !saving.has(current.id)) drafts.delete(current.id);
  else drafts.set(current.id, value);
  noteStatus();
};
$('#save-notes').onclick = async () => {
  const { id, company } = current;
  if (saving.has(id) || !drafts.has(id)) return;
  const notes = drafts.get(id);
  saving.add(id);
  noteStatus();
  try {
    const saved = await api('/api/notes/' + encodeURIComponent(id), { notes });
    records = records.map(b => b.id === id ? {...b,notes:saved.notes,updatedAt:saved.updatedAt} : b);
    if (drafts.get(id) === saved.notes) drafts.delete(id);
    if (current?.id === id) current = records.find(b=>b.id===id);
  } catch (error) { message('Could not save notes for ' + company + '. ' + error.message, true); }
  finally {
    saving.delete(id);
    noteStatus();
  }
};
$('#export').onclick = () => {
  if (drafts.has(current.id)) return message('Save your edits before exporting.', true);
  const channel = selectedFor(current,opportunityReport(current));
  const snapshot = channel ? {...current,viewChannel:channel} : current;
  const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = (current.company.replace(/[^a-z0-9]+/gi, '-').slice(0, 80) || 'account') + '-brief.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('#enterprise-audit')?.addEventListener('click', async () => {
  if (!current) return;
  const overview = current.sections?.[0]?.items || [];
  const activity = overview[0]?.text || '';
  const families = overview.slice(1).filter(i => i.status === 'verified').map(i => i.title).slice(0, 6).join(', ');
  const channels = Object.entries(current.buyerChannels || {}).filter(([, c]) => c.status === 'confirmed').map(([k, c]) => `${k} (${c.buyers.join(', ')})`).join('; ');
  const rivals = (current.competitorMap || []).map(r => r.name).join(', ');
  const blocked = (current.sections?.[1]?.items || []).find(i => i.title === 'Unverified rivals (bot-protected sites)')?.text || '';
  const checks = (current.websiteChecks || []).filter(c => ['AI crawlers', 'Pricing & crawlability', 'Sitemap', 'JSON-LD', 'llms.txt'].includes(c.kind)).map(c => `- ${c.kind} [${c.status}]: ${c.detail}`).join('\n');
  const consensus = (current.sections?.[2]?.items || []).find(i => i.title === 'Reddit user consensus')?.text || '';
  const notes = ($('#notes')?.value || current.notes || '').trim();
  const prompt = [
    `Run an enterprise-aeo-audit for ${current.company} (${current.identity?.approved || current.website}) using the Sales Command Center context below:`,
    '',
    `Company: ${current.company}`,
    `Website: ${current.identity?.approved || current.website}`,
    activity ? `Snapshot: ${activity}` : '',
    channels ? `Confirmed channels: ${channels}` : '',
    families ? `Core categories: ${families}` : '',
    rivals ? `Verified competitors: ${rivals}` : '',
    blocked ? `Blocked competitors note: ${blocked}` : '',
    consensus ? `Reddit baseline: ${consensus}` : '',
    checks ? `\nCurrent website signals:\n${checks}` : '',
    notes ? `\nInbound / AE context:\n${notes}` : '',
    '',
    'Run the 3 parallel tracks (deep per-path crawler/sitemap check via site_check.py, off-site roundup & Reddit/YouTube gap check, and branded accuracy / comparison-page check), output the Enterprise Pre-Call Dossier with a ChatFeatured AE Demo & Pilot Plan, and save the finished markdown dossier to your conversation artifact directory as `deep-audit.md` using write_file so Sales Command Center ingests it automatically without needing an HTTP POST.'
  ].filter(v => v !== '').join('\n');
  const btn = $('#enterprise-audit');
  if (btn) btn.disabled = true;
  message('Launching Deep Audit in Antigravity…');
  try {
    const res = await api('/api/enterprise-audit', { briefId: current.id, title: 'Deep Audit · ' + current.company, prompt });
    if (res.launched) {
      current.deepAudit = { status: 'running', markdown: '', updatedAt: new Date().toISOString(), ...(res.conversationId ? { conversationId: res.conversationId } : {}) };
      renderPrep(current);
      $('#summary').innerHTML = summaryMarkup(current);
      pollDeepAudit(current.id);
      accountList();
      selectTab('report');
      message('Deep Audit running in Antigravity — AEO Opportunity Report will upgrade automatically when finished.');
      return;
    }
  } catch { /* Fall back to clipboard copy below. */ } finally { if (btn) btn.disabled = false; }
  try { await navigator.clipboard.writeText(prompt); message('Standalone mode — copied Deep Audit prompt to clipboard. Paste into Antigravity.'); }
  catch { message('Clipboard unavailable.', true); }
});
$('#copy-hubspot')?.addEventListener('click', async () => {
  if (!current) return;
  const overview = current.sections?.[0]?.items || [];
  const activity = overview[0]?.text || '';
  const offerings = overview.slice(1).map(i => i.title).slice(0, 6).join(', ');
  const channels = Object.entries(current.buyerChannels || {}).filter(([,c]) => c.status === 'confirmed').map(([k,c]) => `${k} (${c.buyers.join(', ')})`).join('; ');
  const competitors = (current.competitorMap || []).map(r => r.name).join(', ');
  const deepHub = current.deepAudit?.status === 'complete' ? parseDeepAudit(current.deepAudit.markdown) : null;
  const questions = deepHub?.aeQuestions?.length
    ? deepHub.aeQuestions.slice(0, 3).map((q, i) => `${i + 1}. ${q}`).join('\n')
    : (current.sections?.[3]?.items || []).slice(0, 3).map((q, i) => `${i + 1}. ${q.text}`).join('\n');
  const notes = ($('#notes')?.value || current.notes || '').trim();
  const stripHtml = s => String(s || '').replace(/<[^>]+>/g, '').trim();
  const lines = [
    `Account: ${current.company} (${current.website})`,
    `Researched: ${(current.researchedAt || current.createdAt || '').slice(0, 10)}`,
    activity ? `Overview: ${activity}` : '',
    offerings ? `Core categories: ${offerings}` : '',
    channels ? `Buyer channel: ${channels}` : '',
    competitors ? `Competitors to validate: ${competitors}` : '',
    deepHub?.verdict ? `\nDeep Audit verdict:\n${stripHtml(deepHub.verdict)}` : '',
    deepHub?.hooks?.length ? `\nDeep Audit priority hooks:\n${deepHub.hooks.map((h, i) => `${i + 1}. ${stripHtml(h)}`).join('\n')}` : '',
    questions ? `\nDiscovery questions:\n${questions}` : '',
    notes ? `\nAE notes:\n${notes}` : ''
  ].filter(Boolean).join('\n');
  try { await navigator.clipboard.writeText(lines); message('Copied HubSpot note.'); }
  catch { message('Clipboard unavailable. Copy from Pre-call summary or notes.', true); }
});
$('#delete-brief')?.addEventListener('click', event => {
  if (!current) return;
  const target = current;
  if (!confirm(`Delete the saved brief for ${target.company}?`)) return;
  guarded(event.currentTarget, async () => {
    await api('/api/delete/' + encodeURIComponent(target.id), {});
    drafts.delete(target.id);
    records = records.filter(b => b.id !== target.id);
    if (records.length) showBrief(records[0]);
    else showIntake();
    message(`Deleted ${target.company}.`);
  });
});
$('#print').onclick = () => window.print();
$('#import').onclick = () => $('#import-file').click();
$('#import-file').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  await guarded($('#import'), async () => {
    if (file.size > 300000) throw new Error('Brief exceeds 300 KB.');
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw new Error('Choose a valid JSON research brief.'); }
    await addBrief('/api/import', data);
  });
  event.target.value = '';
};
$('#usage-refresh').onclick=e=>guarded(e.currentTarget,async()=>{
  const {workspace,summary}=await api('/api/usage');
  const rows=Array.isArray(workspace)&&workspace.length?workspace:summary;
  $('#usage-results').innerHTML=rows.map(s=>'<h3>'+escape(s.mode)+' · '+s.count+' run'+(s.count===1?'':'s')+'</h3><p>'+Object.entries(s.medians).map(([k,m])=>escape(k)+' median '+escape(m.value??'Not measured')+' (n='+m.n+')').join(' · ')+'</p>').join('');
});
$('#usage-export').onclick=e=>guarded(e.currentTarget,async()=>{
  const data=await api('/api/usage'),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='research-usage.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
window.addEventListener('beforeunload', event => {
  if (drafts.size || saving.size) { event.preventDefault(); event.returnValue = ''; }
});
try {
  [records, productLibrary] = await Promise.all([api('/api/briefs'),api('/api/product-knowledge').catch(()=>[])]);
  if (!Array.isArray(productLibrary)) productLibrary = [];
  accountList();
  const id = new URL(location.href).searchParams.get('brief');
  if (id) {
    const brief = records.find(b => b.id === id);
    if (brief) showBrief(brief);
    else message('This brief is missing from this library. Select a saved account or prepare a new one.', true);
  }
} catch (error) { message('Could not open the library. ' + error.message, true); }
const pending = sessionStorage.getItem('research-job');
if (pending) startResearch('', pending);

