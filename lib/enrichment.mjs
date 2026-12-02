import {randomUUID} from 'node:crypto';
import {publicUrl,hostOf} from './public-web.mjs';
import {validateBrief} from './brief.mjs';
import {validateAlignment} from './identity.mjs';
import {mentionsLabel,offeringKey} from './evidence.mjs';
import {channelHit} from './local-brief.mjs';

function offeringMatches(text, offering) {
  if (mentionsLabel(text, offering)) return true;
  const parts = offeringKey(offering).split(/[^a-z0-9]+/i).filter(Boolean);
  // If the prospect offering names a specific model (e.g. "Neo98 & Neo75 Prebuilt Mechanical Keyboard"),
  // also allow matching its trailing product category on a competitor's official page.
  const hasModelQualifier = parts.length >= 3 && /\d|&|\b(?:pro|core|mini|max|plus|custom|prebuilt|wireless|mk\d+)\b/i.test(offering);
  if (hasModelQualifier) {
    const tail2 = parts.slice(-2).join(' ');
    if (tail2.length >= 6 && mentionsLabel(text, tail2)) return true;
    const tail1 = parts.at(-1);
    if (tail1.length >= 5 && mentionsLabel(text, tail1)) return true;
  }
  return false;
}

export function competitorGap(b,channel,offering) {
  const c=b?.buyerChannels?.[channel];
  if (!['B2B','B2C'].includes(channel)||!b?.preparation||b.identity?.state!=='supported'||c?.status!=='confirmed'||!c.offerings.includes(offering))throw Error('Select an evidenced offering and confirmed buyer channel from a saved local brief.');
  const ids=c.familyEvidence?.find(f=>f.offering===offering)?.sources || [];
  const evidence=b.sources.filter(s=>ids.includes(s.id)&&hostOf(s.url)===hostOf(b.website)).map(s=>({
    url:s.url,title:s.title,excerpt:s.excerpts?.find(t=>mentionsLabel(t,offering))?.slice(0,500)||''
  }));
  if(!evidence.length)throw Error('No official family evidence was available for that category.');
  return {company:b.company,website:b.website,channel,offering,buyers:c.buyers.slice(0,3),evidence:evidence.slice(0,3),
    question:'Which businesses offer this category to the same buyers? Return official product evidence for the overlap.'};
}

export async function verifyCandidate(candidate,gap,inspect,signal) {
  const url=publicUrl(candidate.url);
  const a=hostOf(url),b=hostOf(gap.website);
  if(a===b||a.endsWith('.'+b)||b.endsWith('.'+a)||/(^|\.)chatfeatured\.com$/i.test(hostOf(url)))throw Error('The source must belong to an independent alternative.');
  const result=await inspect(url,{signal});
  if(result.identity.state!=='supported'||!result.officialPage)throw Error('The alternative’s official identity could not be confirmed.');
  const page=result.officialPage(), name=result.identity.name;
  const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  if(normalize(name)===normalize(gap.company))throw Error('The candidate identifies itself as the prospect.');
  if (candidate.name && !normalize(name).includes(normalize(candidate.name)) && !normalize(candidate.name).includes(normalize(name)))throw Error('Alternative name does not match the source.');
  const quote=page.excerpts.find(t=>offeringMatches(t,gap.offering) && (!candidate.quote || normalize(t).includes(normalize(candidate.quote))));
  // Tie the buying motion to the overlap. A separate unrelated department on
  // a competitor homepage cannot establish who purchases the selected family.
  const otherChannel=gap.channel==='B2B'?'B2C':'B2B';
  const focused=offeringMatches(page.title,gap.offering) && !page.excerpts.some(t=>channelHit(t,otherChannel));
  const buyerQuote=page.excerpts.find(t=>channelHit(t,gap.channel) && (offeringMatches(t,gap.offering)||focused));
  if(!quote || !buyerQuote)throw Error('Could not verify this category and paying channel on the candidate page. Try a more specific official product page.');
  return {name,quote,source:{id:'alt-'+randomUUID().slice(0,12),url:page.url,title:page.title,accessed:page.accessed,excerpts:[...new Set([quote,buyerQuote])]}};
}

export function enrichedVersion(base,gap,verified,run) {
  const c=base.buyerChannels[gap.channel], family=c.familyEvidence.find(f=>f.offering===gap.offering);
  const next=structuredClone(base);next.competitorMap??=[];
  for(const v of verified){
    const existing=next.competitorMap.find(r=>r.name.toLowerCase()===v.name.toLowerCase());
    const source=next.sources.find(s=>s.url===v.source.url && s.excerpts?.includes(v.quote))||v.source;
    if(source===v.source)next.sources.push(source);
    const refs=[...family.sources,source.id];
    if(existing){
      const overlap=existing.overlaps.find(o=>o.channel===gap.channel);
      if(overlap)overlap.offerings=[...new Set([...overlap.offerings,gap.offering])];
      else existing.overlaps.push({channel:gap.channel,offerings:[gap.offering]});
      existing.sources=[...new Set([...existing.sources,...refs])];
      existing.reason='The cited official pages document overlap for '+existing.overlaps.map(o=>o.channel+' '+o.offerings.join(', ')).join(' and ')+'.';
    } else next.competitorMap.push({name:v.name,relationship:'category-specific',reason:'The cited official pages document '+gap.offering+' and a '+gap.channel+' purchasing path.',overlaps:[{channel:gap.channel,offerings:[gap.offering]}],sources:refs});
  }
  next.sections[1].items=next.competitorMap.map(r=>({title:r.name,text:r.reason,status:'verified',sources:r.sources}));
  const now=new Date().toISOString(); next.id=randomUUID();next.previousBriefId=base.id;next.createdAt=now;next.updatedAt=now;
  if(run)next.researchRun={...run,briefId:next.id};
  validateBrief(next);validateAlignment(next,next.identity);return next;
}

