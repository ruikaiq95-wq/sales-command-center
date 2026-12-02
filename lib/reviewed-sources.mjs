import {readFile} from 'node:fs/promises';
import {hostOf} from './public-web.mjs';
import {validateBrief} from './brief.mjs';

function applyPack(brief, pack, today) {
  if (!pack || today < pack.reviewed || today > pack.reviewBy) return brief;
  const channelKey = pack.channel || 'B2C';
  const c = brief.buyerChannels?.[channelKey];
  const pattern = new RegExp(pack.offeringPattern || 'gaming (?:mouse|mice)', 'i');
  const family = c?.status === 'confirmed' && c.familyEvidence?.find(f => pattern.test(f.offering));
  if (!family) return brief;
  const briefHost = hostOf(brief.website);
  const competitors = (pack.competitors || []).filter(r => hostOf(r.url) !== briefHost);
  if (!competitors.length && !(pack.community || []).length) return brief;
  const category = pack.categoryLabel || family.offering;
  const note = pack.exclusionNote ?? (pack.host === 'wlmouse.com' ? ' No overlap is asserted for keyboards, IEMs or mousepads.' : '');
  const b = structuredClone(brief);
  const source = (id, title, url, claim, scope) => {
    if (!b.sources.some(s => s.id === id)) b.sources.push({id, title, url, accessed: pack.reviewed, scope, excerpts: [claim]});
    return id;
  };
  b.competitorMap ??= [];
  const rows = [];
  const prefix = pack.idPrefix || 'reviewed-alt-';
  for (const [i, r] of competitors.entries()) {
    const id = source(prefix + i, r.name + ' — ' + r.product, r.url, r.claim, 'Reviewed source pack; not re-fetched during this run. Product overlap only; no rankings or buyer shortlist established.');
    const refs = [...family.sources, id];
    const reason = r.claim + ' Potential alternative for ' + category + '; confirm the actual buyer shortlist.' + note;
    if (!b.competitorMap.some(v => v.name.toLowerCase() === r.name.toLowerCase())) {
      b.competitorMap.push({name: r.name, relationship: 'category-specific', reason, overlaps: [{channel: channelKey, offerings: [family.offering]}], sources: refs});
    }
    rows.push({title: r.name + ' · ' + r.product, text: reason, status: 'hypothesis', sources: refs});
  }
  if (rows.length) {
    b.sections[1].items = [...b.sections[1].items.filter(i => i.title !== 'Competitive evidence needed' && !rows.some(r => r.title === i.title)), ...rows];
  }
  for (const [i, r] of (pack.community || []).entries()) {
    const id = source('reviewed-reddit-' + i, 'Reddit · ' + r.title, r.url, r.summary, 'Community anecdote, not verified product facts or representative market research. Reviewed ' + pack.reviewed + '.');
    const title = 'Reddit buyer question · ' + r.title;
    if (!b.sections[2].items.some(v => v.title === title)) b.sections[2].items.push({title, text: r.summary + ' Suggested prompt: “' + r.prompt + '” Discovery: ' + r.discovery + ' Frequency is unmeasured; confirm with the prospect.', status: 'hypothesis', sources: [id, ...family.sources]});
  }
  const coverage = ' Includes a manually reviewed competitor' + (pack.community?.length ? '/Reddit' : '') + ' pack dated ' + pack.reviewed + '; not live search.' + (pack.community?.length ? ' Community frequency is unknown.' : '');
  if (!b.coverageNote?.includes('manually reviewed')) b.coverageNote = ((b.coverageNote || '').slice(0, 650 - coverage.length) + coverage);
  return {...b, ...validateBrief(b)};
}

// Curated, dated evidence. This is not a background web-search provider.
export async function addReviewedSources(brief, {today = new Date().toISOString().slice(0, 10), packs} = {}) {
  packs ??= JSON.parse(await readFile(new URL('../knowledge/reviewed-account-sources.json', import.meta.url), 'utf8'));
  const pack = packs.find(p => p.host === hostOf(brief.website));
  return applyPack(brief, pack, today);
}

// Match verified category-level competitor packs for any account whose confirmed offerings fit.
export async function addCategoryCompetitors(brief, {today = new Date().toISOString().slice(0, 10), packs} = {}) {
  packs ??= JSON.parse(await readFile(new URL('../knowledge/reviewed-account-sources.json', import.meta.url), 'utf8'));
  let out = brief;
  for (const pack of packs.filter(p => p.host === '*')) {
    out = applyPack(out, pack, today);
  }
  return out;
}
