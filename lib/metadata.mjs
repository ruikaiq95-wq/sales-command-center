function check(ok,field) { if (!ok) throw Error('Invalid '+field+'.'); }
function str(x,max=800,empty=false) {check(typeof x==='string' && x.length<=max && (empty||x.trim()),'metadata text');return x.trim();}
function seq(x,fn,max=30) {check(Array.isArray(x)&&x.length<=max,'metadata list');return x.map(v=>fn(v));}
function one(x,values) {check(values.includes(x),'metadata state');return x;}
function date(x) {check(/^\d{4}-\d\d-\d\d(?:T.*Z)?$/.test(x)&&Number.isFinite(Date.parse(x)),'metadata date');return x;}
function url(x) {const u=new URL(x);check(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password,'source URL');return u.href;}
const host = s => new URL(s).hostname.replace(/^www\./,'');
const optionalUrl = x => x==null?null:url(x);
const list = x => seq(x,v=>str(v,350),12);
const count = x => {if(x==null)return null;check(Number.isSafeInteger(x)&&x>=0,'reported count');return x;};
export const channelNames=['B2B','B2C'];
export const channelStates=['confirmed','plausible','not established','explicitly excluded'];
export function productFacts(rows) {
  const ids=new Set();
  return seq(rows,v=>{
    const id=str(v.id,80), u=url(v.url);
    check(!ids.has(id)&&new URL(u).protocol==='https:'&&['chatfeatured.com','docs.chatfeatured.com'].includes(new URL(u).hostname),'product source');
    ids.add(id);
    const fact={id,url:u,title:str(v.title,180),claim:str(v.claim,550),scope:str(v.scope,350),verified:date(v.verified),reviewBy:date(v.reviewBy),type:one(v.type,['capability','limits'])};
    check(fact.reviewBy>=fact.verified,'review deadline');return fact;
  });
}
export function validRun(v) {
  const out={id:str(v.id,100),provider:one(v.provider,['Codex CLI']),mode:one(v.mode,['Quick','Deep','Identity','Competitors']),status:one(v.status,['complete','failed','cancelled','timed out','validation failed','running','interrupted']),started:date(v.started),ended:v.ended?date(v.ended):null};
  for(const k of ['input','cachedInput','output','reasoning','searches','elapsedMs','promptLength','sourceCount','cacheHits'])out[k]=count(v[k]);
  for(const k of ['model','requestedEffort','effort','reportedModel','reportedEffort','promptVersion','briefId'])out[k]=v[k]==null?null:str(v[k],150);
  return out;
}
export function validObservation(v) {
  const id=str(v.id,100);
  check(/^[a-zA-Z0-9_-]+$/.test(id),'observation ID');
  const row={id,prompt:str(v.prompt,600),channel:one(v.channel,channelNames),branded:one(v.branded,[true,false]),observedAt:date(v.observedAt),status:one(v.status,['completed','partial','failed']),reviewed:one(v.reviewed,[true,false]),response:str(v.response,3500,true)};
  for(const k of ['engine','model','locale','settings'])row[k]=str(v[k]||'',150,true);
  for(const k of ['mention','recommendation'])row[k]=one(v[k],['yes','no','unknown']);
  row.citations=seq(v.citations,url,12);
  row.competitorMentions=list(v.competitorMentions);row.competitorRecommendations=list(v.competitorRecommendations);
  if(row.status==='completed'&&row.reviewed)check(row.response&&row.observedAt.includes('T'),'reviewed response and timestamp');
  row.revision=count(v.revision)??1;return row;
}
function uniqueLabels(values, field) {
  const keys = values.map(v => v.toLowerCase());
  check(new Set(keys).size === values.length, field);
  return values;
}

function channelPreparation(raw, channel, cite) {
  const buyer = str(raw.buyer, 250), offering = str(raw.offering, 350);
  check(channel.buyers.includes(buyer) && channel.offerings.includes(offering), 'channel preparation buyer or offering');
  const buyers = channel.familyEvidence?.find(f => f.offering === offering)?.buyers;
  check(!buyers?.length || buyers.includes(buyer), 'buyer for prepared offering');
  const openers = uniqueLabels(seq(raw.openers, q => str(q, 350), 2), 'opening questions');
  check(openers.length === 2, 'two opening questions');
  const prep = {buyer, offering, openers, sources: cite(raw.sources, offering)};
  for (const key of ['moment','mechanism','outcome','unknown','question']) prep[key] = str(raw[key], 550);
  if (raw.demoPrompt) prep.demoPrompt = str(raw.demoPrompt, 550);
  return prep;
}

export function validMetadata(raw,website,sources) {
  const out={};
  const refs=ids=>seq(ids,id=>{check(sources.some(s=>s.id===id),'evidence source reference');return id;},15);
  const evidence=e=>({sourceId:refs([e.sourceId])[0],claim:str(e.claim)});
  if (raw.viewChannel) out.viewChannel = one(raw.viewChannel, channelNames);
  if(raw.origin)out.origin=one(raw.origin,['live','example','offline','imported','local']);
  if(raw.preparation) {
    const p=raw.preparation;
    out.preparation={method:one(p.method,['rules','ollama']),detail:str(p.detail,400),elapsedMs:count(p.elapsedMs)};
    if(p.method==='ollama'){
      out.preparation.model=str(p.model,100);
      for(const key of ['inputTokens','outputTokens','inferenceMs','loadedBytes','vramBytes'])out.preparation[key]=count(p[key]);
    }
  }
  if(raw.previousBriefId)out.previousBriefId=str(raw.previousBriefId,100);
  if(raw.researchedAt)out.researchedAt=date(raw.researchedAt);
  if(raw.identity) {
    const i=raw.identity;
    const value={submitted:url(i.submitted),resolved:optionalUrl(i.resolved),canonical:optionalUrl(i.canonical),approved:optionalUrl(i.approved),state:one(i.state,['supported','uncertain','conflicting','unavailable']),name:str(i.name,180,true),activity:str(i.activity,650,true),reason:str(i.reason,650),checkedAt:date(i.checkedAt),evidence:seq(i.evidence,e=>({url:url(e.url),title:str(e.title,350),excerpt:str(e.excerpt,800,true)}),8),candidates:seq(i.candidates||[],url,5)};
    if(i.originalInput)value.originalInput=str(i.originalInput,2000);
    if(i.confirmedAt)value.confirmedAt=date(i.confirmedAt);
    if(value.state==='supported')check(value.approved&&value.resolved&&host(website)===host(value.approved)&&host(value.resolved)===host(value.approved)&&value.name&&value.activity&&value.evidence.some(e=>host(e.url)===host(website))&&sources.some(s=>host(s.url)===host(website))&&(host(value.submitted)===host(value.approved)||value.confirmedAt),'supported identity provenance');
    else check(!value.approved,'unresolved approved host');
    out.identity=value;
  }
  const official = new Set(sources.filter(s => host(s.url) === host(website)).map(s => s.id));
  function familyCitations(ids, c, offering) {
    const supported = refs(ids);
    const family = c.familyEvidence?.find(f => f.offering === offering);
    const expected = family?.sources || c.evidence.map(e => e.sourceId);
    check(supported.some(id => official.has(id) && expected.includes(id)), 'first-party offering citation for ' + offering);
    return supported;
  }
  if(raw.buyerChannels) {
    out.buyerChannels={};
    for(const key of channelNames) {
      const c=raw.buyerChannels[key];check(c,'buyer channel');
      const val={status:one(c.status,channelStates),buyers:list(c.buyers),offerings:list(c.offerings),salesMotion:str(c.salesMotion,250,true),unknowns:list(c.unknowns),evidence:seq(c.evidence,evidence,12)};
      if(['confirmed','explicitly excluded'].includes(val.status))check(val.evidence.length&&val.evidence.some(e=>host(sources.find(s=>s.id===e.sourceId).url)===host(website)),'channel evidence');
      if(val.status==='confirmed'){
        check(val.buyers.length&&val.offerings.length,'confirmed buyer and offering');
        const claims=val.evidence.map(e=>e.claim).join(' ');
        if(key==='B2C' && /(?:their|clients?['’]|customers?['’]) (?:own )?(?:end users?|consumers?|shoppers?)/i.test(claims))
          check(/direct[- ]to[- ]consumer|sells? (?:.{1,55} )?directly to|consumer checkout|residential (?:store|orders?)/i.test(claims),'direct consumer purchasing evidence');
        check(!/^(?:may|might|possibly|potentially)\b/i.test(claims),'confirmed channel evidence');
      }
      if (c.category) val.category = str(c.category, 160);
      if (c.familyEvidence) {
        val.familyEvidence = seq(c.familyEvidence, f => {
          const offering = str(f.offering, 350), ids = refs(f.sources);
          check(val.offerings.includes(offering) && ids.some(id => official.has(id)), 'official offering evidence');
          const buyers = seq(f.buyers || [], b => one(b, val.buyers), 12);
          return {offering, buyers, sources: ids};
        }, 12);
        uniqueLabels(val.familyEvidence.map(f => f.offering), 'duplicate offering evidence');
      }
      if (c.prep && val.status === 'confirmed') {
        // Optional research prose can fail independently of company and channel identity.
        try { val.prep = channelPreparation(c.prep, val, (ids, name) => familyCitations(ids, val, name)); }
        catch { /* The report labels its evidence-based local fallback. */ }
      }
      out.buyerChannels[key]=val;
    }
  }
  if (raw.competitorMap) {
    out.competitorMap = seq(raw.competitorMap, r => {
      const name = str(r.name, 160), sourcesUsed = refs(r.sources);
      const overlaps = seq(r.overlaps, o => {
        const channel = one(o.channel, channelNames), c = out.buyerChannels?.[channel];
        check(c?.status === 'confirmed', 'competitor buyer channel for ' + name);
        const offerings = uniqueLabels(seq(o.offerings, label => one(label, c.offerings), 12), 'duplicate competitor offering');
        check(offerings.length, 'competitor offering overlap');
        for (const label of offerings) familyCitations(sourcesUsed, c, label);
        return {channel, offerings};
      }, 2);
      check(overlaps.length && sourcesUsed.some(id => !official.has(id) && !/(^|\.)chatfeatured\.com$/.test(host(sources.find(s => s.id === id).url))), 'independent competitor evidence for ' + name);
      uniqueLabels(overlaps.map(o => o.channel), 'duplicate competitor channel');
      return {name, overlaps, relationship: one(r.relationship, ['direct','category-specific','adjacent/substitute']), reason: str(r.reason, 600), sources: sourcesUsed};
    }, 16);
    uniqueLabels(out.competitorMap.map(r => r.name), 'duplicate competitor name');
  }
  if (raw.coverageNote) out.coverageNote = str(raw.coverageNote, 650);
  if(raw.promptMap) {
    out.promptMap=seq(raw.promptMap,p=>{
      const v={channel:one(p.channel,channelNames),text:str(p.text,550),stage:str(p.stage,80),branded:one(p.branded,[true,false]),buyer:str(p.buyer,250),offering:str(p.offering,350),geography:str(p.geography||'',100,true),rationale:str(p.rationale,550),priority:str(p.priority,300),sources:refs(p.sources)};
      if (p.competitor) v.competitor = str(p.competitor, 160);
      const c = out.buyerChannels?.[v.channel];
      check(c?.status === 'confirmed' && v.sources.length, 'proposed prompt evidence');
      if (p.families) {
        v.families = uniqueLabels(seq(p.families, f => one(f, c.offerings), 12), 'duplicate prompt family');
        check(v.families.length && c.buyers.includes(v.buyer), 'prompt family and buyer');
        for (const label of v.families) familyCitations(v.sources, c, label);
      } else {
        check(v.sources.some(id => c.evidence.some(e => e.sourceId === id)), 'channel prompt citations');
      }
      return v;
    },12);
  }
  if(raw.websiteChecks)out.websiteChecks=seq(raw.websiteChecks,c=>({kind:str(c.kind,100),url:url(c.url),status:one(c.status,['observed','missing','unavailable','not checked','inconclusive']),detail:str(c.detail,800,true),httpStatus:count(c.httpStatus),checkedAt:date(c.checkedAt)}),24);
  if(out.identity?.state==='supported'&&out.websiteChecks)check(out.websiteChecks.every(c=>host(c.url)===host(out.identity.approved)),'website check domain');
  if(raw.productFacts)out.productFacts=productFacts(raw.productFacts);
  if(raw.observations){out.observations=seq(raw.observations,validObservation,100);check(new Set(out.observations.map(o=>o.id)).size===out.observations.length,'duplicate observation IDs');}
  if(raw.researchRun)out.researchRun=validRun(raw.researchRun);
  if(raw.deepAudit && typeof raw.deepAudit==='object'){
    out.deepAudit={status:one(raw.deepAudit.status||'complete',['running','complete']),markdown:str(raw.deepAudit.markdown||'',60000,true),updatedAt:date(raw.deepAudit.updatedAt),...(raw.deepAudit.conversationId?{conversationId:str(raw.deepAudit.conversationId,120)}:{})};
  }
  return out;
}
