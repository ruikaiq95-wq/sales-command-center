import {buyerProfile,commercialHypothesis} from './buyer-profile.mjs';
import {channelNames} from './metadata.mjs';

export function channelProfiles(brief) {
  const legacy=buyerProfile(brief);
  return channelNames.map(channel=>{
    const c=brief.buyerChannels?.[channel];
    const evidence=legacy.evidence.filter(f=>f.groups.includes(channel));
    if(!c) {
      if(!evidence.length){
        const pattern=channel==='B2B'?/\b(?:wholesale (?:orders?|program|accounts?)|trade (?:accounts?|pricing|program)|dealer (?:orders?|program)|volume quot(?:es|ations)|commercial purchasing program)\b/i:/\b(?:residential (?:checkout|shop)|direct[- ]to[- ]consumer (?:shop|store)|consumer checkout)\b/i;
        for(const i of brief.sections[0].items){
          const citations=brief.sources.filter(s=>i.sources.includes(s.id)&&new URL(s.url).hostname.replace(/^www\./,'')===new URL(brief.website).hostname.replace(/^www\./,''));
          if(i.status==='verified'&&citations.length&&pattern.test(i.text)&&!/(?:\bnot|\bno|might|possibly|doesn’t|doesn't)/i.test(i.text)){
            evidence.push({quote:i.text,citations,groups:[channel],description:legacy.offering?.description||''});break;
          }
        }
      }
      const offering=evidence.find(f=>f.description) || (legacy.segment===channel?legacy.offering:null);
      const profile={segment:evidence.length?channel:'Unknown',tags:legacy.tags,evidence,offering};
      return {channel,status:evidence.length?'inferred':'not established',buyers:[channel==='B2B'?'organizational buyers':'individual shoppers'],offerings:offering?[offering.description]:[],evidence,profile,hypothesis:commercialHypothesis(profile),unknowns:[]};
    }
    const facts=c.evidence.map(e=>({quote:e.claim,citations:brief.sources.filter(s=>s.id===e.sourceId),groups:[channel]}));
    const offering=c.offerings.length&&facts.length?{...facts[0],description:c.offerings.join(', ')}:null;
    // Reuse the industry vocabulary with a channel-only overview to prevent cross-channel leakage.
    const factsForTags=[...c.evidence.map(e=>({text:e.claim,status:'verified',sources:[e.sourceId]}))];
    if(offering)factsForTags.push({text:'The company sells '+c.offerings.join(' and ')+' to '+(channel==='B2B'?'businesses':'consumers')+'.',status:'verified',sources:[c.evidence[0].sourceId]});
    const scoped=buyerProfile({...brief,sections:[{title:'Company overview',items:factsForTags}]});
    if(channel==='B2C'&&/online (?:store|order)|retail checkout/i.test(c.salesMotion))scoped.tags.B2C=[...new Set([...scoped.tags.B2C,'retail','ecommerce'])];
    const profile={segment:c.status==='confirmed'?channel:'Unknown',tags:scoped.tags,evidence:facts,offering};
    return {...c,channel,evidence:facts,profile,hypothesis:commercialHypothesis(profile)};
  });
}

const distinct = values => [...new Set(values)];
const textKey = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function evidenceFor(c, label) {
  return c.familyEvidence?.find(f => f.offering === label)?.sources ||
    distinct(c.evidence.flatMap(e => e.citations.map(s => s.id)));
}

function mappedCompetitors(brief, channel) {
  return (brief.competitorMap || []).flatMap(r => {
    const overlaps = r.overlaps.filter(o => o.channel === channel);
    return overlaps.length ? [{...r, overlaps}] : [];
  });
}

function hasPromptSupport(p, brief, competitors) {
  const text = textKey(p.text);
  const mentions = name => (' ' + text + ' ').includes(' ' + textKey(name) + ' ');
  if (!p.branded && (mentions(brief.company) || (brief.competitorMap || []).some(r => mentions(r.name)))) return false;
  const names = (brief.competitorMap || []).filter(r => mentions(r.name)).map(r => r.name);
  if (p.competitor) names.push(p.competitor);
  if (/\b(?:versus|vs\.?|compared (?:with|to))\s+\p{Lu}/u.test(p.text) && !names.length) return false;
  return names.every(name => p.branded && competitors.some(r => textKey(r.name) === textKey(name) &&
    r.overlaps.some(o => o.offerings.some(f => (p.families || [p.offering]).includes(f))) &&
    r.sources.some(id => p.sources.includes(id) && new URL(brief.sources.find(s => s.id === id).url).hostname.replace(/^www\./,'') !== new URL(brief.website).hostname.replace(/^www\./,''))));
}

function nearDuplicate(a,b) {
  const left = new Set(textKey(a).split(' ')), right = new Set(textKey(b).split(' '));
  const shared = [...left].filter(w => right.has(w)).length;
  return shared / new Set([...left, ...right]).size >= 0.82;
}

export function proposedPrompts(brief, c, budget = 5) {
  if (!['confirmed','inferred'].includes(c.status) || !c.offerings.length || !c.evidence.length || budget < 1) return [];
  const competitors = mappedCompetitors(brief, c.channel);
  const saved = brief.promptMap?.filter(p => p.channel === c.channel) || [];
  const plan = [];
  for (const p of saved) {
    if (hasPromptSupport(p, brief, competitors) && !plan.some(q => textKey(q.text) === textKey(p.text) || (nearDuplicate(q.text, p.text) && q.offering === p.offering))) plan.push(p);
  }
  if (plan.length) return plan.slice(0,budget);
  // Evidence coverage, then stable names, break ties without favoring provider array order.
  const overlapCount = label => competitors.filter(r => r.overlaps.some(o => o.offerings.includes(label))).length;
  const labels = distinct(c.offerings).sort((a,b) => evidenceFor(c,b).length - evidenceFor(c,a).length ||
    overlapCount(b) - overlapCount(a) || a.localeCompare(b,'en'));
  const business = c.channel === 'B2B';
  function prompt(stage, families, text, rationale, priority, branded = false) {
    const buyer = c.familyEvidence?.find(f => f.offering === families[0])?.buyers?.[0] || c.buyers[0];
    return {channel:c.channel, stage, text, branded, buyer, offering:families.join(', '), families, geography:'', rationale, priority,
      sources:distinct(families.flatMap(f => evidenceFor(c,f)))};
  }
  const first = labels[0], buyer = c.buyers.find(b => b !== 'commercial buyers') || c.buyers[0];
  const isTech = /\b(?:ai|software|saas|agent|crm|platform|automation|outreach|analytics)\b/i.test(labels.join(' '));
  if (labels.length === 1) {
    const discoveryText = isTech ? `What are the best ${first} options for ${buyer} right now?` : `Which ${business?'suppliers':'brands'} should ${buyer} consider for ${first}?`;
    const discovery = prompt('Category discovery',[first],discoveryText,
      'Explore how a buyer might form an initial shortlist.', 'Introduces the category.');
    const requirements = prompt(business?'Supplier requirements':'Product comparison',[first],`What should I compare when choosing ${first}?`,
      'Identify the details that could influence the next buying decision.', 'Closest to a purchase decision.');
    const evaluation = prompt('Branded accuracy',[first],`What are ${brief.company}'s current pricing, key specs, or limitations for ${first}?`,
      'Check whether AI engines hallucinate outdated prices or features (separate from discovery score).', 'Accuracy check only — keep out of discovery score.',true);
    return [requirements,discovery,evaluation].slice(0,budget);
  }
  const wordSet = s => new Set(textKey(s).replace(/s\b/g, '').split(' ').filter(Boolean));
  const subsumes = (a, b) => {
    const wa = wordSet(a), wb = wordSet(b);
    return wa.size !== wb.size && ([...wa].every(w => wb.has(w)) || [...wb].every(w => wa.has(w)));
  };
  // Prefer the more specific label when one is a word-subset of another (e.g. "AI agent" vs "AI sales agent").
  const leadLabel = labels.find((l, i) => i > 0 && subsumes(labels[0], l) && l.length > labels[0].length) || labels[0];
  const secondBroad = labels.find(l => l !== leadLabel && !subsumes(leadLabel, l));
  const category = c.category || (secondBroad ? [leadLabel, secondBroad].join(' and ') : leadLabel);
  const broadDiscovery = isTech
    ? `What are the best ${category} options right now?`
    : `Which ${business?'suppliers':'brands'} should ${buyer} consider when researching ${category}?`;
  plan.push(prompt('Category discovery',secondBroad ? [leadLabel, secondBroad] : [leadLabel],broadDiscovery,
    'Explore category discovery before narrowing the shortlist.', 'Opens with the range of offerings.'));
  for (const [i,label] of labels.slice(0,budget-1).entries()) {
    const questions = [
      ['Requirements', `What should I check before choosing ${label}?`, 'Identify decision criteria for this offering.'],
      ['Comparison', `How can I compare options for ${label}?`, 'Explore differences a buyer could use to narrow the field.'],
      ['Use case', `How can I tell which ${label} would fit my needs?`, 'Connect a use case to the evidence a buyer would look for.'],
      ['Shortlisting', `Which questions should I ask when shortlisting ${label}?`, 'Identify information needed before contacting a provider.']
    ];
    const [stage,text,rationale] = questions[i % questions.length];
    plan.push(prompt(stage,[label],text,rationale,'Adds a distinct evidenced offering.'));
  }
  return plan;
}

function prepareChannel(brief, c, budget) {
  const prompts = proposedPrompts(brief, c, budget);
  const competitors = mappedCompetitors(brief, c.channel);
  const prep = c.prep;
  const sources = prep?.sources || distinct(c.evidence.flatMap(f => f.citations.map(s => s.id)));
  const hypothesis = prep ? {
    moment:prep.moment, mechanism:prep.mechanism, outcome:prep.outcome, unknown:prep.unknown, question:prep.question,
    facts:[{quote:prep.buyer + ' · ' + prep.offering, citations:brief.sources.filter(s => sources.includes(s.id))}]
  } : c.hypothesis;
  const lead = prompts.find(p => p.text === prep?.demoPrompt) || prompts[0];
  const topOfferings = c.offerings.slice(0, 3).join(', ');
  const primaryOffer = lead?.families?.[0] || c.offerings[0] || lead?.offering || 'the offering';
  if (!prep && c.status === 'confirmed' && lead && !hypothesis.reason) {
    const cleanCitations = distinct(c.evidence.flatMap(f => f.citations)).slice(0, 2);
    hypothesis.facts = [{quote: `${brief.company} sells ${topOfferings} to ${c.buyers[0]} (${c.salesMotion || 'direct purchasing'}).`, citations: cleanCitations}];
    if (c.channel === 'B2C') {
      hypothesis.moment = `Shoppers researching ${primaryOffer} (${brief.company}'s direct-to-consumer lineup) often ask AI assistants to compare specs, build quality, and competing brands before visiting a product page.`;
      hypothesis.mechanism = `If AI answers clearly explain ${brief.company}'s product differentiation and cite its official pages alongside category rivals, shoppers are more likely to shortlist and click through.`;
      hypothesis.outcome = `Higher-intent product-page visits and more first-time orders from buyers who already understand why ${brief.company} fits their setup.`;
      hypothesis.unknown = `Whether ${brief.company} currently appears in AI buyer comparisons for ${primaryOffer}, which competitors get cited instead, and how AI referrals convert.`;
    } else {
      const next = c.salesMotion ? 'the next step (' + c.salesMotion + ')' : 'contacting sales';
      hypothesis.moment = `${c.buyers[0]} evaluating ${primaryOffer} may ask AI assistants to compare suppliers and technical requirements before ${next}.`;
      hypothesis.mechanism = `Clear, cited supplier evidence in AI answers can help ${brief.company} reach the shortlist before a formal quote or demo request.`;
      hypothesis.outcome = `More qualified commercial inquiries from buyers whose requirements already match ${brief.company}'s capabilities.`;
      hypothesis.unknown = `Which criteria put a supplier on the shortlist for ${primaryOffer}, and whether ${brief.company} is cited in those comparisons.`;
    }
    hypothesis.question = 'Thinking of a recent ' + (c.channel === 'B2B' ? 'inquiry' : 'purchase') +
      ', what helped the buyer decide which ' + primaryOffer + ' to consider?';
  }
  const buyerLabel = c.buyers.find(b => b !== 'commercial buyers') || c.buyers[0];
  const opening = prep?.openers || [
    `When ${buyerLabel} ask ChatGPT, Gemini, Claude, or Perplexity high-intent questions about ${primaryOffer}, do you know if ${brief.company} gets cited—and which competitors get recommended instead?`,
    `If your team wanted dated, verifiable AI-search wins (not just a visibility score) to justify AEO to leadership, which ${primaryOffer} buyer questions would matter most?`
  ];
  const aeoUnknowns = prep ? [prep.unknown, ...c.unknowns, hypothesis.unknown] : [
    `How is ${brief.company} currently tracking citations and recommendations across ChatGPT, Gemini, Claude, and Perplexity—not just Google clicks?`,
    `Which late-stage, high-intent ${primaryOffer} buyer prompts would make a live multi-engine audit worth acting on?`
  ];
  const unknowns = distinct(aeoUnknowns.filter(Boolean)).slice(0,2);
  const warnings = [];
  if (competitors.length < 2) warnings.push(competitors.length ? 'Limited competitive coverage. One overlap is sourced for this channel. Ask which other alternatives buyers consider.' : 'No category-specific competitor overlap has been documented for this channel.');
  const supplied = brief.promptMap?.filter(p => p.channel === c.channel) || [];
  if (brief.promptMap?.length && !supplied.length) warnings.push('No research questions were supplied for this channel. These questions were derived locally from saved offerings.');
  if (supplied.length && !supplied.every(p => prompts.includes(p))) warnings.push('The sample omits duplicate, excess or unsupported questions. Check the evidence for any brand comparison.');
  const focused = prompts.filter(p => !p.branded && !/category discovery/i.test(p.stage));
  const covered = new Set(focused.flatMap(p => p.families || [p.offering]));
  if (c.offerings.length >= 3 && covered.size <= 1 && focused.length) warnings.push('The proposed questions concentrate on one family. Ask which other evidenced offerings matter before the demo.');
  if (c.offerings.length >= 3 && !prompts.some(p => /discovery/i.test(p.stage))) warnings.push('The sample lacks a broad category-discovery question. Confirm how buyers first find the category.');
  if (!c.familyEvidence || c.offerings.some(f => !c.familyEvidence.some(e => e.offering === f))) warnings.push('Some families have channel-level evidence only. Confirm their scope against the source pages.');
  return {...c, prompts, competitors, hypothesis, opening, unknowns, lead, sources, warnings,
    preparationLabel:prep?'Research hypothesis':'Locally derived from saved evidence'};
}

export function opportunityReport(brief) {
  const blocked = Boolean(brief.identity && brief.identity.state !== 'supported');
  const profiles = blocked ? [] : channelProfiles(brief);
  const active = profiles.filter(c => ['confirmed','inferred'].includes(c.status));
  const deep = brief.researchRun?.mode === 'Deep';
  // If a Deep plan omits one channel, reserve space for its local questions.
  const budgetFor = c => {
    if (!deep) return 5;
    const others = active.filter(other => other !== c);
    const reserved = others.reduce((n,other) => {
      const supplied = brief.promptMap?.filter(p => p.channel === other.channel).length || 0;
      return n + (supplied ? Math.min(supplied,9) : (brief.promptMap?.length ? 3 : 6));
    },0);
    return 12 - reserved;
  };
  const channels = profiles.map(c => active.includes(c) ? prepareChannel(brief,c,budgetFor(c)) : c);
  return {blocked, channels, visible:channels.filter(c => c.prompts), identity:brief.identity, checks:brief.websiteChecks || [],
    researchDate:brief.researchedAt || brief.sources.map(s=>s.accessed).sort().at(-1) || null};
}

// Use the installed, dated publisher library as the authority for proposed demonstrations.
export function demoCapability(p, products, checks = [], today = new Date().toISOString().slice(0,10)) {
  if (!p) return null;
  const need = [p.stage,p.text,p.rationale].join(' ');
  let id, why;
  if (/referral|conversion tracking|analytics integration/i.test(need)) {
    id='referrals'; why='Trace an identifiable referral through an available analytics event.';
  } else if (/crawl|sitemap|structured data|website accessibility/i.test(need)) {
    if (!checks.some(c => ['observed','missing'].includes(c.status))) return null;
    id='site'; why='Inspect the specific resource identified by the dated website check.';
  } else if (/draft|article|content (?:plan|coverage)/i.test(need)) {
    id='review'; why='Review a proposed content opportunity with the account before drafting.';
  } else if (/product (?:details|specifications)|product[- ]page|listing|before ordering|seller polic/i.test(need)) {
    id='shopping'; why='Inspect the listing details a buyer would need for this decision.';
  } else if (/citations?|cited|sources? (?:inform|support)|comparison|compare/i.test(need)) {
    id='sources'; why='Inspect which brands and pages inform a tracked comparison.';
  } else {
    id='monitor'; why='Use this proposed question to demonstrate how a buyer shortlist could be investigated.';
  }
  const fact = products.find(f => f.id === id && f.type === 'capability' && f.verified <= today && f.reviewBy >= today);
  return fact ? {fact, why} : null;
}

