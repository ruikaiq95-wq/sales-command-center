import {item, sections, validateBrief} from './brief.mjs';
import {validateAlignment} from './identity.mjs';
import {mentionsLabel, cleanCategory, offeringKey} from './evidence.mjs';
import {modelStatus, synthesize, modelPassages, discoveryOpenings} from './ollama.mjs';

const distinct = a => [...new Set(a.filter(Boolean))];
const b2bEnabler = /\b(?:(?:ecommerce|order|b2b|dtc|d2c|direct[- ]to[- ]consumer|retail|warehouse) fulfillment|fulfillment services?|3pl|freight forwarding|customs brokerage|supply chain (?:management|logistics|platform)|direct[- ]to[- ]consumer (?:brands?|merchants?|fulfillment|logistics|orders?|sales|channels?|stores?|businesses?|shipments?|customers?)|your (?:direct[- ]to[- ]consumer|dtc|d2c|ecommerce|retail|consumer)|for (?:ecommerce |dtc |d2c )?(?:brands?|merchants?))\b/i;
const business = /\b(?:wholesale|trade (?:account|program|quote|customer)|volume quote|commercial (?:quote|orders?|buyers?|customers?|sales)|facility operators?|for (?:gyms|retailers|manufacturers|businesses|enterprises|organizations|merchants|brands|agencies|startups|founders|companies|developers?|engineers?|(?:sales|outbound|marketing|gtm|growth|revenue|content|product|finance|engineering|operations|hr|it|legal|security|procurement|software|supply chain|logistics) teams?)|to (?:gyms|retailers|manufacturers|businesses|enterprises|organizations|merchants|brands|agencies|startups|founders|companies)|(?:book|schedule|request) (?:a |qualified )?demos?|your icp|(?:outbound|sales|finance|engineering|operations|procurement|product|software|supply chain|logistics) teams?|finance operations|accounts payable|corporate (?:credit )?cards?|spend management|expense management|enterprise (?:spend|software|platform|plan|teams?|customers?)|enterprise[- ]grade|soc ?2|\bsso\b|\bsaml\b|transactional (?:and marketing )?emails?|email api|developer (?:platform|tools?)|product analytics|session replay|feature flags|error tracking|issue tracking|planning and building products|geschäftskunden|gewerbekunden|händlerzugang|für den fachhandel|b2b (?:saas|sales|outbound|marketing|orders|accounts|procurement|teams?|fulfillment))\b/iu;
const consumer = /\b(?:direct(?:ly)? to (?:individuals|consumers|shoppers)|direct[- ]to[- ]consumer|home gym owners|for (?:home use|households|home buyers|individual shoppers)|residential (?:store|orders?|customers?)|consumer checkout|add to (?:cart|bag|basket)|für privatkunden|shop.{1,95}for (?:women|men)|in den warenkorb|choose options)\b|(?:sale|regular)\s+price\s+(?:from\s+)?[$€£]\d+|[$€£]\d{1,3}(?:,\d{3})*\.\d{2}\b/iu;
const tentative = /\b(?:might|possibly|does not|do not|not available|no wholesale|kein[en]?|clients?['’] (?:own )?(?:customers|consumers)|their (?:own )?(?:end users|customers|consumers)|help.{0,35}(?:reach|target) (?:shoppers|consumers))\b/i;
const keys=['B2B','B2C'];
export function channelHit(text,channel) {
  if(tentative.test(text))return false;
  if(channel==='B2B')return business.test(text) || b2bEnabler.test(text);
  if(b2bEnabler.test(text))return false;
  // A trade-only checkout is also a shopping cart.
  if(business.test(text) && !/direct[- ]to[- ]consumer|directly to (?:consumers|individuals)|households|individual shoppers|home gym owners|für privatkunden/i.test(text))return false;
  return consumer.test(text);
}
function buyerFor(text,channel) {
  return text.match(channel==='B2B'?/\b(?:facility operators|gym operators|retailers|manufacturers|merchants|ecommerce brands|businesses|enterprises|organizations|brands|agencies|startups|founders|developers|engineers|(?:sales|outbound|marketing|gtm|growth|revenue|content|product|finance|engineering|operations|procurement|software|supply chain|logistics) teams?|fachhändler|gewerbekunden)\b/iu:/\b(?:home gym owners|households|individual shoppers|home buyers|privatkunden|consumers)\b/iu)?.[0] ||
    (channel==='B2B'?'commercial buyers':'individual shoppers');
}
const nonFamily=/^(?:welcome|our (?:mission|story|team|values)|about |who we are|what we do|trade |contact|shipping|why |how |the |frequently asked|testimonials?|compare |buy |find |introducing|shop now|best sellers|commercial (?:program|quote)|residential store)/i;
function familyRows(pages,company,extra) {
  const rows=[];
  for(const p of pages) {
    for(const label of p.families) {
      if (nonFamily.test(label)||label.toLowerCase().includes(company.toLowerCase())||/^(?:read|learn|more|home|overview|our range)$/i.test(label)) continue;
      const quote=p.excerpts.find(t=>mentionsLabel(t,label));
      if(quote) rows.push({label,sourceId:p.id,quote});
    }
  }
  const labels=new Map();
  return [...rows,...extra].map(r=>{const k=offeringKey(r.label);if(!labels.has(k))labels.set(k,r.label);return {...r,label:labels.get(k)};})
    .filter((r,i,a)=>a.findIndex(v=>v.label===r.label&&v.sourceId===r.sourceId)===i);
}
function channelSummary(pages,rows,channel) {
  const hits=pages.flatMap(p=>p.excerpts.filter(t=>channelHit(t,channel)).map(quote=>({sourceId:p.id,quote})));
  const other=channel==='B2B'?'B2C':'B2B';
  const otherHits=pages.some(p=>p.excerpts.some(t=>channelHit(t,other)));
  const pageHits=rows.filter(r=>hits.some(h=>h.sourceId===r.sourceId) &&
    (!pages.find(p=>p.id===r.sourceId).excerpts.some(t=>channelHit(t,other)) || channelHit(r.quote,channel)));
  const corresponding=channel==='B2B' && hits.length && !otherHits
    ? [...pageHits, ...rows.filter(r=>!pageHits.includes(r))]
    : pageHits;
  const labels=distinct(corresponding.map(r=>r.label)).slice(0,12);
  const rawBuyers=distinct(hits.map(h=>buyerFor(h.quote,channel)));
  const buyers=rawBuyers.filter((b,i)=>rawBuyers.findIndex(v=>v.toLowerCase().replace(/s$/,'')===b.toLowerCase().replace(/s$/,''))===i).slice(0,6);
  const status=hits.length?(labels.length?'confirmed':'plausible'):'not established';
  const unknown=channel==='B2B'?'Which requirements put a supplier on the buyer’s shortlist?':'What information helps an individual buyer choose before ordering?';
  return {status,buyers,offerings:labels,salesMotion:status==='confirmed'?(channel==='B2B'?'commercial purchasing':'direct consumer purchasing'):'',
    evidence:hits.filter((h,i)=>hits.findIndex(v=>v.sourceId===h.sourceId)===i).slice(0,12).map(h=>({sourceId:h.sourceId,claim:h.quote})),
    familyEvidence:labels.map(label=>({offering:label,buyers,sources:distinct(corresponding.filter(r=>r.label===label).map(r=>r.sourceId))})),unknowns:[unknown]};
}

export function rulesBrief(identity,packet,extraFamilies=[]) {
  const {pages,gaps}=packet;
  if (!pages.length) throw Error('No official page was available. Check an alternative official URL.');
  const sources=pages.map(({id,title,url,accessed,excerpts})=>({id,title,url,accessed,excerpts}));
  const rows=familyRows(pages,identity.name,extraFamilies);
  const buyers=Object.fromEntries(keys.map(k=>[k,channelSummary(pages,rows,k)]));
  const familyKey=offeringKey;
  const top=rows.map(r=>r.label).filter((label,i,a)=>a.findIndex(v=>familyKey(v)===familyKey(label))===i).slice(0,12);
  const family=top[0]||'the offering';
  const trade=buyers.B2B.status==='confirmed'?buyers.B2B:null;
  const retail=buyers.B2C.status==='confirmed'?buyers.B2C:null;
  const retailOnly=Boolean(retail && !trade);
  let other=top[1]||family;
  if(retailOnly && other===retail.offerings[0]) other=top.find(v=>v!==retail.offerings[0] && v!==family) || family;
  const fourthOffer=top.length>=3 && offeringKey(other).includes(offeringKey(family)) ? (top.find(v=>v!==family && v!==other && v!==retail?.offerings[0]) || other) : other;
  const firstQuestion=trade?'When '+trade.buyers[0]+' evaluate '+trade.offerings[0]+', who signs off and what evidence do they need?':
    retail?'What do shoppers need to know about '+retail.offerings[0]+' before they place an order?':
    'For '+family+', who pays you directly and who ultimately uses it?';
  const secondQuestion=retail && trade?'How do individual buyers compare '+retail.offerings[0]+', and how does that differ from a commercial order?':
    'What typically prompts someone to start comparing options for '+other+'?';
  const qs=[firstQuestion,secondQuestion,
    'Which alternatives do buyers mention for '+family+', and what do they compare first?',
    'What question about '+fourthOffer+' would you want an AI assistant to answer accurately for a prospective buyer?',
    'If we explored that question in a demo, what would make the result worth acting on?'
  ];
  const overview=[item('Business activity',identity.activity,'verified',[pages[0].id]),...top.map(label=>{
    const r=rows.find(v=>v.label===label);
    const text=/\.card|Share on|Filter and sort|Sale price/i.test(r.quote) ? 'The official catalogue lists '+label+'. See the cited page for specifications and current availability.' : r.quote;
    return item(label,text,'verified',[r.sourceId]);
  })];
  const mentions=pages.flatMap(p=>p.excerpts.filter(t=>/\b(?:competitor[s]? (?:include|such as)|competes (?:directly )?with|alternative to (?:other )?(?:brands?|suppliers?|vendors?|platforms?))\b/i.test(t)).map(t=>item('Candidate mentioned on the official site',t,'hypothesis',[p.id]))).slice(0,3);
  const content=[overview,[...mentions,item('Competitive evidence needed','Confirm the alternative’s own offering and paying buyers before recording a supported overlap.','missing')],
    [item('Buyer research moment','A buyer considering '+family+' may compare requirements before contacting a seller. Confirm the actual research path in discovery.','hypothesis',rows.length?[rows[0].sourceId]:[])],
    qs.map((q,i)=>item('Question '+(i+1),q)),
    [item('Demo direction','Select a proposed buyer question for '+family+' and confirm what the buyer wants to investigate in ChatFeatured.')],
    [item('Baseline and attribution','Missing: qualified traffic, AI referrals, conversion events and conversion rates by source. Confirm the baseline period and attribution method.','missing'),item('Unit economics','Missing: average order or deal value, gross margin, repeat purchase or retention, and customer acquisition costs. Confirm with finance before calculating ROI.','missing'),item('Investment and decision criteria','Missing: budget, implementation and content costs, staff capacity, decision owner, timeline and acceptable payback. Do not equate AI mentions with incremental revenue.','missing')]];
  return {schemaVersion:1,company:identity.name,website:identity.approved,sources,buyerChannels:buyers,sections:sections.map((title,i)=>({title,items:content[i]})),notes:'',
    coverageNote:('Reviewed '+pages.length+' official page'+(pages.length===1?'':'s')+'. '+(top.length?'Offering coverage follows the available excerpts.':'Specific product or service families need confirmation.')+' '+gaps.join(' ')).trim().slice(0,650)};
}

const textKey = value => value.trim().normalize('NFC').replace(/\u00ad/g, '').replace(/\s+/g, ' ').toLowerCase();
const boundedText = (value, max) => typeof value === 'string' && value.trim() && value.length <= max;
const numbers = value => value.match(/\d+(?:[.,]\d+)*/g) ?? [];
const validQuestion = value => boundedText(value, 350) && value.trim().endsWith('?');
const objectRow = row => row !== null && typeof row === 'object' && !Array.isArray(row);

// Only projected fields reach benchmark diagnostics. A bad passage ID never
// causes us to copy free-form model text or a passage from another account.
function diagnosticField(value, max) {
  if (typeof value !== 'string') return null;
  if (/[<>]|\b(?:bearer|password|api[_ -]?key|secret|access[_ -]?token)\b|[\w.+-]+@[\w.-]+\.[a-z]+|[\w-]{32,}/i.test(value))
    return '[redacted]';
  return value.replace(/[\u0000-\u001f]/g, ' ').slice(0, max);
}

export function passageMentionsLabel(text, label) {
  return mentionsLabel(textKey(text), textKey(label));
}

function mergeDraft(draft, identity, packet, onDiagnostic) {
  if (!objectRow(draft) || Object.keys(draft).some(k => !['summary', 'families', 'discovery', 'angles', 'competitors', 'prompts'].includes(k)) ||
      !Array.isArray(draft.families) || draft.families.length > 12 || !Array.isArray(draft.discovery) ||
      draft.discovery.length > 5 || !Array.isArray(draft.angles) || draft.angles.length > 2)
    throw Error('Invalid local model output shape.');

  const base = rulesBrief(identity, packet);
  const passages = new Map(modelPassages(packet).map(p => [p.id, p]));
  const existing = new Set(base.sections[0].items.map(row => textKey(row.title)));
  const families = [];
  let rejected = 0;
  function reject(kind, index, check, row, passage) {
    rejected++;
    const citedId = typeof row?.passageId === 'string' ? row.passageId.split('.')[0] : row?.sourceId;
    const sourceId = passage?.sourceId ?? packet.pages.find(page => page.id === citedId)?.id ?? null;
    onDiagnostic({kind, row: index + 1, check, sourceId,
      passageId: diagnosticField(row?.passageId, 80),
      ...(kind === 'family' ? {label: diagnosticField(row?.label, 72),
        quote: diagnosticField(passage?.text, 310)} : {})});
  }

  const skuFamily = s => /\b(?:[a-z]{1,4}\d{1,4}|\d{2,4}[a-z]{1,3}|mk\d+|v\d+)\b| - |\(/i.test(s) && !/^(?:606|620|621)\b/.test(s);
  for (const [index, row] of draft.families.entries()) {
    const passage = passages.get(row?.passageId), label = typeof row?.label === 'string' ? row.label.trim() : '';
    let check;
    if (!passage) check = 'unknown passage ID';
    else if (!boundedText(row.label, 72)) check = 'invalid label length';
    else if (passage.text.trim().length < 14) check = 'passage too short';
    else if (!passageMentionsLabel(passage.text, label)) check = 'label absent from selected passage';
    else if (textKey(label) === textKey(identity.name) || nonFamily.test(label) || !cleanCategory(label) || skuFamily(label)) check = 'excluded family label';
    if (check) { reject('family', index, check, row, passage); continue; }
    if (existing.has(textKey(label))) continue;
    if (base.sections[0].items.length - 1 + families.length >= 12) { reject('family', index, 'catalogue limit reached', row, passage); continue; }
    existing.add(textKey(label));
    families.push({label, quote: passage.evidenceText, sourceId: passage.sourceId});
  }

  const brief = rulesBrief(identity, packet, families);
  if (typeof draft.summary === 'string' && draft.summary.trim().length >= 24 && draft.summary.trim().length <= 360 && brief.sections[0].items[0]) {
    brief.sections[0].items[0].text = draft.summary.trim();
  }
  const questions = [...brief.sections[3].items];
  const openings = discoveryOpenings(brief).map(textKey);
  const filled = new Set();
  let additions = families.length;
  for (const [index, row] of draft.discovery.entries()) {
    const passage = passages.get(row?.passageId);
    if (!passage || !validQuestion(row?.question)) {
      reject('discovery', index, passage ? 'invalid question' : 'unknown passage ID', row, passage);
      continue;
    }
    const question = row.question.trim();
    const key = textKey(question);
    const slot = openings.findIndex((opening, idx) => key.startsWith(opening + ' ') || (idx === 4 && key.startsWith('what outcome would you want from a chatfeatured demo ')));
    if (slot < 0 || /\b(?:our|ours)\b/i.test(question) || question.split(/\s+/).length > 40) {
      reject('discovery', index, 'question outside the AE discovery format', row, passage);
      continue;
    }
    if (/free gifts?|prize draw|winning chances|giveaways?|black friday|sorting options|sort by|filter and sort|alphabetically|free (?:standard )?shipping|shipping threshold|cart requirements|return policy|cookie/i.test(question)) { reject('discovery', index, 'promotional or navigation content rather than durable discovery', row, passage); continue; }
    const evidenceNumbers = new Set(numbers(passage.text));
    if (numbers(question).some(value => !evidenceNumbers.has(value))) {
      reject('discovery', index, 'number absent from selected passage', row, passage);
      continue;
    }
    const tokens=s=>new Set(textKey(s).split(/\W+/).filter(w=>w.length>3&&!['what','which','your','would','about','their','before','buyers','customers'].includes(w)));
    const currentTokens=tokens(question);
    const repeated=[...filled].some(n=>{const other=tokens(questions[n].text);return [...currentTokens].filter(w=>other.has(w)).length/Math.max(1,Math.min(currentTokens.size,other.size))>0.8;});
    if(repeated){reject('discovery',index,'repeated question meaning',row,passage);continue;}
    const externalComp=/\b(?:competitor[s]?|other brands?|other suppliers?|other manufacturers?|alternative brands?|rivals?|competing)\b/i.test(question);
    if(slot===2 && ((/\b(?:prebuilt|pre-built|diy|building (?:their|your) own|custom)\b/i.test(question) || /\b(?:vs\.?|versus)\b/i.test(question)) && !externalComp || (/\b(?:resellers?|stockists?|authorized dealers?)\b/i.test(question) && !/\b(?:reseller|distribution|wholesale)\b/i.test(identity.activity)))) {reject('discovery',index,'internal product choice is not external competition',row,passage);continue;}
    if (filled.has(slot)) { reject('discovery', index, 'duplicate question topic', row, passage); continue; }
    if (key === textKey(questions[slot].text)) continue;
    questions[slot] = item('Question ' + (slot + 1), question, 'hypothesis', [passage.sourceId]);
    filled.add(slot);
    additions++;
  }
  brief.sections[3].items = questions;

  for (const [index, row] of draft.angles.entries()) {
    const channel = keys.includes(row?.channel) ? brief.buyerChannels[row.channel] : null;
    const family = base.buyerChannels[row?.channel]?.familyEvidence?.find(f => f.offering === row.offering);
    if (!channel || channel.status !== 'confirmed' || channel.prep || !family?.sources.includes(row.sourceId)) {
      reject('angle', index, 'unsubstantiated channel, offering or source', row);
      continue;
    }
    if (!Array.isArray(row.openers) || row.openers.length !== 2 || !row.openers.every(validQuestion) ||
        textKey(row.openers[0]) === textKey(row.openers[1]) || !validQuestion(row.question) ||
        !['moment', 'mechanism', 'outcome', 'unknown'].every(key => boundedText(row[key], 400))) {
      reject('angle', index, 'invalid angle text or questions', row);
      continue;
    }
    channel.prep = {buyer: channel.buyers[0], offering: family.offering, sources: [row.sourceId],
      openers: row.openers.map(q => q.trim()), moment: row.moment.trim(), mechanism: row.mechanism.trim(),
      outcome: row.outcome.trim(), unknown: row.unknown.trim(), question: row.question.trim()};
    try {
      const checked = validateBrief(brief);
      if (!checked.buyerChannels[row.channel].prep) throw Error();
      validateAlignment(checked, identity);
      additions++;
    } catch {
      delete channel.prep;
      reject('angle', index, 'angle failed brief or company alignment checks', row);
    }
  }
  if (Array.isArray(draft.prompts) && draft.prompts.length) {
    const confirmedEntry = Object.entries(brief.buyerChannels || {}).find(([, c]) => c.status === 'confirmed' && c.familyEvidence?.length);
    if (confirmedEntry) {
      const [chKey, ch] = confirmedEntry;
      const primaryFam = ch.familyEvidence[0];
      const brandBase = identity.name.trim().replace(/\s+(?:official|inc\.?|llc|ltd\.?|store|shop)\s*$/i, '').trim() || identity.name.trim();
      const brandRe = new RegExp('\\b' + brandBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
      const unbranded = [];
      let brandedAccuracy = null;
      for (const p of draft.prompts.slice(0, 5)) {
        if (!objectRow(p) || !validQuestion(p.text) || !boundedText(p.stage, 60) || !boundedText(p.rationale, 300)) continue;
        const text = p.text.trim(), stage = p.stage.trim();
        const isBranded = brandRe.test(text) || /accuracy|fact|branded/i.test(stage);
        if (isBranded) {
          if (!brandedAccuracy && /accuracy|fact|branded/i.test(stage)) {
            brandedAccuracy = {
              channel: chKey, stage: 'Branded accuracy', text, branded: true,
              buyer: ch.buyers[0], offering: primaryFam.offering, families: [primaryFam.offering],
              geography: '', rationale: p.rationale.trim(), priority: 'Accuracy check only — keep out of discovery score.',
              sources: primaryFam.sources
            };
          }
          continue;
        }
        unbranded.push({
          channel: chKey, stage, text, branded: false,
          buyer: ch.buyers[0], offering: primaryFam.offering, families: [primaryFam.offering],
          geography: '', rationale: p.rationale.trim(),
          priority: /problem|pain/i.test(stage) ? 'Buyer-problem unbranded prompt (no vendor jargon).' : 'Unbranded AEO discovery prompt.',
          sources: primaryFam.sources
        });
      }
      const combined = brandedAccuracy ? [...unbranded.slice(0, 4), brandedAccuracy] : unbranded;
      if (unbranded.length >= 2) { brief.promptMap = combined; additions++; }
    }
  }
  if (!additions) throw Error('No supported model additions were retained.' +
    (rejected ? ' Rejected ' + rejected + ' model row(s).' : ''));
  const checked = validateBrief(brief);
  validateAlignment(checked, identity);
  const detail = 'Prepared with the installed local model.' +
    (rejected ? ' Omitted ' + rejected + ' model row(s) during validation.' : '') +
    (filled.size < 5 ? ' Rules supplied the remaining discovery questions.' : '');
  const suggestedCompetitors = Array.isArray(draft.competitors)
    ? draft.competitors.filter(c => objectRow(c) && boundedText(c.name, 100) && boundedText(c.url, 300) && boundedText(c.reason, 260)).slice(0, 5)
    : [];
  return {brief: checked, detail, suggestedCompetitors};
}

export async function prepareLocal(identity,packet,{mode='Local AI',signal,onProgress=()=>{},onDiagnostic=()=>{},readiness=modelStatus,infer=synthesize}={}) {
  const start=Date.now();
  let b=rulesBrief(identity,packet), method='rules', detail='Rules selected.', metrics={}, suggestedCompetitors=[];
  if(mode!=='Rules'){
    try {
      const status=await readiness(signal);detail=status.message;
      if(status.ready){
        onProgress('Drafting discovery and buyer hypotheses with the on-device model…');
        const result=await infer(identity,packet,b,signal);
        const merged=mergeDraft(result.draft,identity,packet,onDiagnostic);
        b=merged.brief;method='ollama';detail=merged.detail;metrics=result.metrics;suggestedCompetitors=merged.suggestedCompetitors;
      }
    } catch(err){signal?.throwIfAborted();detail='Rules used. '+(err.message||'Local synthesis unavailable.').slice(0,220);}
  }
  signal?.throwIfAborted();
  b.preparation={method,detail,elapsedMs:Date.now()-start,...metrics};
  const validated=validateBrief(b);validateAlignment(validated,identity);
  if (suggestedCompetitors.length) Object.defineProperty(validated, '_suggestedCompetitors', {value: suggestedCompetitors, enumerable: false});
  return validated;
}

