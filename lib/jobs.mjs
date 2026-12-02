import {prepareLocal} from './local-brief.mjs';
import {addReviewedSources,addCategoryCompetitors} from './reviewed-sources.mjs';
import {searchRedditQuestions,summarizeRedditConsensus} from './reddit-search.mjs';
import {competitorGap,verifyCandidate,enrichedVersion} from './enrichment.mjs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {publicUrl,hostOf} from './public-web.mjs';
import {inspectSite,validateAlignment} from './identity.mjs';
import {newRun,endRun} from './telemetry.mjs';
import {validateBrief} from './brief.mjs';

const issue=(message,status=400)=>Object.assign(Error(message),{status});
export function researchJobs({store,runs,directory,researcher,catalogue,inspect=inspectSite,prepare=prepareLocal,readiness,infer,redditSearch}) {
  const liveReddit = redditSearch ?? (inspect === inspectSite ? searchRedditQuestions : null);
  const jobs=new Map();
  const busy=()=>[...jobs.values()].some(j=>j.state.status==='running');
  const get=id=>{const j=jobs.get(id);if(!j)throw issue('Research session expired. Open the saved library or start again.',404);return j;};
  function launch(j,fn) {
    j.state.status='running';
    Promise.resolve().then(fn).catch(e=>{
      j.state.status=j.controller.signal.aborted?'cancelled':'failed';
      j.state.error=j.controller.signal.aborted?'Research cancelled.':e.message;
    });
  }
  async function cached(j,url) {
    if(j.force||j.recheck)return false;
    const prior=(await store.read()).find(b=>hostOf(b.identity?.approved||b.website)===hostOf(url));
    j.controller.signal.throwIfAborted();
    if(!prior)return false;
    Object.assign(j.state,{status:'reuse',saved:{id:prior.id,company:prior.company,date:prior.researchedAt||prior.createdAt,mode:prior.researchRun?.mode||prior.mode},progress:'A saved brief is available.'});
    return true;
  }
  async function full(j) {
    const {identity,checks,collect}=j.candidate;
    if(identity.state!=='supported')throw issue('Confirm an evidenced business identity first.');
    if(await cached(j,identity.approved))return;
    const progress=message=>{j.state.progress=message;};
    progress('Collecting official product and purchasing evidence…');
    const packet=await collect(progress);
    const community = liveReddit ? await (async () => {
      progress('Checking Reddit discussions for buyer questions…');
      const offerings = [...new Set(packet.pages.flatMap(p => p.families || []))].slice(0, 4);
      return liveReddit(identity.name, offerings, {signal: j.controller.signal});
    })() : [];
    if (community.length) packet.community = community;
    if (j.context) packet.inboundContext = j.context;
    const raw=await prepare(identity,packet,{mode:j.mode,signal:j.controller.signal,onProgress:progress,readiness,infer});
    let b=await addReviewedSources(validateBrief(raw));
    if (!b.competitorMap?.length && inspect === inspectSite) b = await addCategoryCompetitors(b);
    if (!b.competitorMap?.length && inspect === inspectSite && raw._suggestedCompetitors?.length) {
      const confirmedEntry = Object.entries(b.buyerChannels || {}).find(([, c]) => c.status === 'confirmed' && c.familyEvidence?.length);
      if (confirmedEntry) {
        const [chKey, ch] = confirmedEntry;
        const homeHint = ((b.sources?.[0]?.title || '') + ' ' + (b.identity?.activity || '')).toLowerCase();
        const primaryFam = ch.familyEvidence.find(f => homeHint.includes(f.offering.toLowerCase())) || ch.familyEvidence[0];
        progress('Verifying suggested competitors on their official websites…');
        const verified = await Promise.all(raw._suggestedCompetitors.map(async cand => {
          try {
            const url = publicUrl(cand.url);
            const h = hostOf(url), selfH = hostOf(b.website);
            if (h === selfH || h.endsWith('.' + selfH) || selfH.endsWith('.' + h) || /(^|\.)chatfeatured\.com$/i.test(h)) return null;
            const res = await inspect(url, {signal: j.controller.signal});
            if (res.identity.state !== 'supported') return {ok: false, name: cand.name.trim(), url, reason: res.identity.reason || 'Site blocked automated check.'};
            return {ok: true, name: res.identity.name || cand.name.trim(), url: res.identity.approved, activity: res.identity.activity, reason: cand.reason.trim()};
          } catch { return {ok: false, name: cand.name.trim(), url: cand.url, reason: 'Site could not be reached.'}; }
        }));
        const good = verified.filter(v => v?.ok).slice(0, 3);
        const goodKeys = new Set(good.map(g => g.name.toLowerCase()));
        const blocked = [...new Set(verified.filter(v => v && !v.ok && v.name && !goodKeys.has(v.name.toLowerCase())).map(v => v.name))].slice(0, 3);
        if (good.length || blocked.length) {
          const today = new Date().toISOString().slice(0, 10);
          const next = structuredClone(b);
          next.competitorMap ??= [];
          const rows = [];
          for (const [i, g] of good.entries()) {
            const id = 'live-alt-' + i;
            if (!next.sources.some(s => s.id === id)) next.sources.push({id, title: g.name + ' — Official site', url: g.url, accessed: today, scope: 'Live-verified official competitor website; confirm the actual buyer shortlist in discovery.', excerpts: [g.activity.slice(0, 480)]});
            const refs = [...primaryFam.sources, id];
            const reason = g.reason + ' Official site verified; confirm whether buyers compare them directly.';
            if (!next.competitorMap.some(v => v.name.toLowerCase() === g.name.toLowerCase())) {
              next.competitorMap.push({name: g.name, relationship: 'category-specific', reason, overlaps: [{channel: chKey, offerings: [primaryFam.offering]}], sources: refs});
              rows.push({title: g.name, text: reason, status: 'hypothesis', sources: refs});
            }
          }
          if (blocked.length) {
            rows.push({title: 'Unverified rivals (bot-protected sites)', text: 'Suggested category rivals whose websites blocked automated checks: ' + blocked.join(', ') + '. Confirm in discovery whether buyers compare them in AI answers.', status: 'hypothesis', sources: primaryFam.sources});
          }
          if (rows.length) {
            next.sections[1].items = [...next.sections[1].items.filter(i => i.title !== 'Competitive evidence needed'), ...rows];
            b = {...next, ...validateBrief(next)};
          }
        }
      }
    }
    if (community.length) {
      const today = new Date().toISOString().slice(0, 10);
      const liveIds = [];
      for (const [i, post] of community.entries()) {
        const id = 'reddit-live-' + i;
        liveIds.push(id);
        if (!b.sources.some(s => s.id === id)) {
          b.sources.push({id, title: 'Reddit r/' + post.subreddit + ' · ' + post.title, url: post.url, accessed: today, published: post.date, scope: 'Community anecdote from Reddit (via PullPush); frequency unmeasured. Validate in discovery.', excerpts: [post.excerpt]});
        }
      }
      const consensus = summarizeRedditConsensus(community, b.company);
      if (consensus && !b.sections[2].items.some(item => item.title === 'Reddit user consensus')) {
        b.sections[2].items.push({title: 'Reddit user consensus', text: consensus, status: 'hypothesis', sources: liveIds});
      }
      for (const [i, post] of community.entries()) {
        const id = liveIds[i];
        const ageTag = post.date ? ` (${post.date}${post.stale ? ' · >18 mo old' : ''})` : '';
        const title = 'Reddit buyer question · r/' + post.subreddit + ageTag + ': ' + post.title;
        if (!b.sections[2].items.some(item => item.title === title)) {
          b.sections[2].items.push({title, text: post.excerpt + ' (Community anecdote; frequency unmeasured. Confirm with the prospect whether buyers ask this before purchasing.)', status: 'hypothesis', sources: [id]});
        }
      }
      b = {...b, ...validateBrief(b)};
    }
    const products=await catalogue();
    for (const source of b.sources) {
      const cachedFact=products.find(f=>f.url===source.url);
      if(cachedFact && hostOf(source.url)!==hostOf(identity.approved))source.accessed=cachedFact.verified;
    }
    validateAlignment(b,identity);
    if(!b.buyerChannels)throw issue('Preparation omitted the independent B2B and B2C channel checks.');
    const now=new Date().toISOString();
    const initialNotes = j.context ? 'Inbound context: ' + j.context : '';
    const brief={...b,mode:'local',origin:'local',id:randomUUID(),createdAt:now,updatedAt:now,researchedAt:now,identity,websiteChecks:checks,productFacts:products,notes:initialNotes};
    validateBrief(brief);
    if(Buffer.byteLength(JSON.stringify(brief))>270000)throw issue('Brief exceeds the portable storage limit.');
    j.controller.signal.throwIfAborted();j.saving=true;
    await store.save(brief);delete j.candidate;
    Object.assign(j.state,{status:'complete',brief,progress:'Local brief saved.'});
  }
  async function enrich(j,action,rawUrl) {
    const signal=j.controller.signal, gap=j.state.gap;
    const run=action==='run-gap'?newRun('Competitors'):null;
    let candidates,brief;
    try {
      if(run){
        await runs.save(run);
        const result=await researcher(gap.website,p=>{j.state.progress=p;},{directory:join(directory,'research-work'),mode:'Competitors',run,gap,signal});
        candidates=result.candidates;
      } else candidates=[{url:publicUrl(rawUrl)}];
      signal.throwIfAborted();
      if(!Array.isArray(candidates)||candidates.length>2)throw issue('Invalid discovery result.');
      const verified=[],failures=[];
      for (const candidate of candidates) {
        try {verified.push(await verifyCandidate(candidate,gap,inspect,signal));}
        catch(e){signal.throwIfAborted();failures.push(e.message);}
      }
      if(!verified.length)throw issue(failures[0]||'No supported competitor was found for this category.');
      if(run){run.sourceCount=verified.length;endRun(run,'complete');}
      signal.throwIfAborted();j.saving=true;
      brief=await store.mutate(rows=>{
        const previous=rows.find(b=>b.id===j.baseId);
        if(!previous)throw issue('The original brief is unavailable.');
        const next=enrichedVersion(previous,gap,verified,run);rows.unshift(next);return next;
      });
      if(run)run.briefId=brief.id;
    } catch(e) {
      if(run && !['timed out','validation failed'].includes(run.status))endRun(run,signal.aborted?'cancelled':run.status==='complete'?'validation failed':'failed');
      throw e;
    } finally {if(run)await runs.save(run);}
    Object.assign(j.state,{status:'complete',brief,progress:'Comparison saved in a new dated brief.'});
  }

  async function preflight(j,url,alternative=false) {
    j.state.progress='Checking public identity and website signals…';
    const result=await inspect(url,{signal:j.controller.signal});
    j.controller.signal.throwIfAborted();
    result.identity.originalInput=j.original;
    if(alternative)result.identity.submitted=j.url;
    j.candidate=result;
    if(j.recheck) {
      const b=j.recheck;
      if(result.identity.state==='supported')try {validateAlignment(b,result.identity);}catch {result.identity.state='conflicting';result.identity.approved=null;result.identity.reason='Saved research does not match the newly checked name and activity.';}
      const date=new Date().toISOString();
      const fresh={...b,id:randomUUID(),createdAt:date,updatedAt:date,researchedAt:b.researchedAt||b.createdAt,identity:result.identity,websiteChecks:result.checks};
      validateBrief(fresh);j.saving=true;await store.save(fresh);
      Object.assign(j.state,{status:'complete',brief:fresh,progress:'Identity rechecked in a new snapshot.'});return;
    }
    if(result.identity.state!=='supported'||alternative) {
      Object.assign(j.state,{status:'decision',candidate:result.identity,progress:result.identity.reason,canConfirm:alternative&&result.identity.state==='supported'});
      return;
    }
    await full(j);
  }
  function start(body) {
    if(busy())throw issue('Research is already running.',409);
    const url=publicUrl(body?.website),mode=body.mode||'Local AI';
    if(!['Local AI','Rules'].includes(mode))throw issue('Choose local AI or rules.');
    const id=randomUUID(),state={id,status:'running',progress:'Checking saved accounts…'};
    const context=typeof body?.context==='string'?body.context.trim().slice(0,400):'';
    const j={state,mode,url,original:body.website,context,force:body.force===true,controller:new AbortController()};
    if(jobs.size>=40){const old=[...jobs].find(([,x])=>x.state.status!=='running');if(old)jobs.delete(old[0]);}
    jobs.set(id,j);
    launch(j,async()=>{
      if(body.gapBriefId){
        const b=(await store.read()).find(b=>b.id===body.gapBriefId);
        if(!b || hostOf(b.website)!==hostOf(url))throw issue('Select a saved account for enrichment.');
        j.baseId=b.id;
        Object.assign(state,{status:'disclosure',gap:competitorGap(b,body.channel,body.offering),progress:'Review the selected category and evidence.'});
        return;
      }
      if(body.recheckId){j.recheck=(await store.read()).find(b=>b.id===body.recheckId);if(!j.recheck||hostOf(j.recheck.website)!==hostOf(url))throw issue('Saved account does not match the check.');}
      if(!await cached(j,url))await preflight(j,url);
    });
    return {...state};
  }
  function action(id,body) {
    const j=get(id),s=j.state;
    if(body.action==='cancel'&&!j.saving&&['running','decision','reuse','disclosure'].includes(s.status)){j.controller.abort();if(s.status!=='running')s.status='cancelled';return s;}
    if(busy())throw issue('Another operation is already running.',409);
    if(s.status==='reuse'&&body.action==='again'){j.force=true;launch(j,()=>j.candidate?full(j):preflight(j,j.url));}
    else if(s.status==='decision'&&body.action==='confirm'&&s.canConfirm){
      j.candidate.identity.confirmedAt=new Date().toISOString();
      j.candidate.identity.reason+=' User confirmed the alternative business after reviewing its source.';
      launch(j,()=>full(j));
    } else if(s.status==='decision'&&body.action==='check'){const url=publicUrl(body.website);launch(j,()=>preflight(j,url,true));}
    else if(s.status==='disclosure' && ['run-gap','check-url'].includes(body.action)){
      if(body.action==='run-gap' && body.useAllowance!==true)throw issue('Choose the action that explicitly uses Codex allowance.');
      launch(j,()=>enrich(j,body.action,body.url));
    } else throw issue('This action is unavailable for the current research state.');
    return s;
  }
  return {start,action,get:id=>get(id).state};
}
