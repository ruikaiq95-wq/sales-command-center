const DAY = 86_400_000;
const sourceTypes = ['independent_research', 'research_firm', 'consultancy_research', 'vendor_first_party'];

function requireField(test, label) {
  if (!test) throw new Error('Invalid market library: ' + label);
}
const filled = value => typeof value === 'string' && value.trim().length > 0;

// Partial publication dates retain their original precision. Use the last possible
// day when deciding whether we can confidently label a publication historical.
function dateEnd(value, partial = false) {
  if (typeof value !== 'string' || !/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(value)) return NaN;
  if (partial && value.length === 4) return Date.parse(value + '-12-31');
  if (partial && value.length === 7) {
    const [year, month] = value.split('-').map(Number);
    return month >= 1 && month <= 12 ? Date.UTC(year, month, 0) : NaN;
  }
  const time = Date.parse(value + 'T00:00:00Z');
  return value.length === 10 && Number.isFinite(time) && new Date(time).toISOString().startsWith(value) ? time : NaN;
}

function checkIds(rows, label) {
  requireField(Array.isArray(rows), label);
  const ids = new Set();
  for (const row of rows) {
    requireField(filled(row?.id) && !ids.has(row.id), 'missing or duplicate ' + label + ' ID');
    ids.add(row.id);
  }
  return ids;
}

export function validateMarketLibrary(data) {
  requireField(data?.schema_version === '1.0', 'schema version');
  requireField(Number.isFinite(dateEnd(data.last_reviewed)), 'last_reviewed date');
  const sourceIds = checkIds(data.sources, 'source');
  checkIds(data.signals, 'signal');
  for (const s of data.sources) {
    for (const key of ['publisher', 'title', 'population', 'method', 'geography', 'limitations']) {
      requireField(filled(s[key]), s.id + ' ' + key);
    }
    requireField(!/^(?:unknown|unspecified|not (?:specified|reported)|n\/?a)$/i.test(s.population.trim()), s.id + ' population');
    requireField(s.sample === null || filled(s.sample) || (Number.isInteger(s.sample) && s.sample > 0), s.id + ' sample');
    requireField(sourceTypes.includes(s.source_type), s.id + ' source type');
    requireField(Number.isFinite(dateEnd(s.published, true)), s.id + ' publication date');
    const url = filled(s.url) && /^https:\/\//i.test(s.url) && URL.canParse(s.url) && new URL(s.url);
    requireField(url && url.protocol === 'https:' && !url.username && !url.password, s.id + ' HTTPS source URL');
  }
  for (const s of data.signals) {
    requireField(sourceIds.has(s.source_id), s.id + ' source_id');
    for (const key of ['claim', 'qualification', 'display_stat', 'discovery_question', 'topic']) {
      requireField(filled(s[key]), s.id + ' ' + key);
    }
    requireField(['B2B', 'B2C', 'BOTH'].includes(s.segment), s.id + ' segment');
    requireField(Array.isArray(s.industry_tags) && s.industry_tags.length && s.industry_tags.every(filled), s.id + ' industries');
    requireField(typeof s.is_counterpoint === 'boolean' && Number.isInteger(s.display_priority), s.id + ' ranking');
    requireField(Number.isFinite(dateEnd(s.verified_as_of)), s.id + ' verified_as_of date');
  }
  return data;
}

export function freshness(library, signal, source, today = new Date()) {
  const checked = dateEnd(signal.verified_as_of);
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return {
    oldPublication: now - Math.min(checked, dateEnd(source.published, true)) >= 180 * DAY,
    reviewDue: now - Math.min(checked, dateEnd(library.last_reviewed)) >= 180 * DAY
  };
}

const discoveryTopics = new Set(['vendor_discovery', 'buyer_research', 'brand_discovery', 'shopping_adoption', 'multichannel_journey', 'ai_in_buying']);
const broadTags = new Set(['general_b2b', 'services']);
// Some catalogue tags describe the audience for a finding. These study samples
// have a narrower population than their broadest tag.
const studyScope = {
  'g2-2026': ['software'], 'usermaven-2026': ['saas'], 'hubspot-aeo-2026': ['crm'],
  'wynter-cmo-2026': ['saas'], 'adobe-retail-2026': ['retail', 'ecommerce'],
  'adobe-consumer-2026': ['consumer_products', 'consumer_services', 'retail', 'ecommerce']
};

function rankedStudies(library, segment, tags) {
  const sources = new Map(library.sources.map(source => [source.id, source]));
  const ranked = [];
  for (const signal of library.signals) {
    if (signal.segment !== segment && signal.segment !== 'BOTH') continue;
    if (signal.source_id === 'adobe-consumer-2026' && segment !== 'B2C') continue;
    const scope = studyScope[signal.source_id];
    if (scope && !scope.some(tag => tags.includes(tag))) continue;
    const overlap = signal.industry_tags.filter(tag => tags.includes(tag) && !broadTags.has(tag));
    const broadFit = segment === 'B2B' ? signal.industry_tags.includes('general_b2b') : signal.source_id === 'gartner-search-2026';
    if (!overlap.length && !broadFit) continue;
    const source = sources.get(signal.source_id);
    const rank = [
      Number(signal.segment === segment), Number(overlap.length > 0), Number(signal.segment === 'B2B' && !signal.industry_tags.includes('general_b2b') && overlap.length > 0),
      Number(source.source_type !== 'vendor_first_party'), Date.parse(source.published),
      Number(discoveryTopics.has(signal.topic)),
      signal.display_priority
    ];
    ranked.push({ signal, source, segment, rank });
  }
  return ranked.sort((a, b) => {
    for (let i = 0; i < a.rank.length; i++) if (a.rank[i] !== b.rank[i]) return b.rank[i] - a.rank[i];
    return a.signal.id.localeCompare(b.signal.id);
  });
}

// Choose at most one finding per study. An alternate replaces only its own card.
export function marketCards(library, profile, override, choices = []) {
  const market = override || profile.segment;
  if (!library || market === 'Unknown') return [];
  const segments = market === 'Hybrid' ? ['B2B', 'B2C'] : [market, market];
  const pools = segments.map(segment => rankedStudies(library, segment, profile.tags[segment] || []));
  const first = pools[0].find(c => !c.signal.is_counterpoint && c.signal.segment === segments[0] && discoveryTopics.has(c.signal.topic))
    || pools[0].find(c => !c.signal.is_counterpoint) || pools[0][0];
  const others = pools[1].filter(c => c.source.id !== first?.source.id);
  const second = others.find(c => c.signal.is_counterpoint) || others[0];
  const defaults = [first, second];
  const requested = defaults.map((card, i) => {
    if (!card || !choices[i] || choices[i] === card.source.id) return card;
    return pools[i].find(c => c.source.id === choices[i]) || card;
  });
  const selected = requested[0] && requested[0].source.id === requested[1]?.source.id ? defaults : requested;
  return selected.flatMap((card, i) => {
    if (!card) return [];
    const candidates = [...new Set(pools[i].map(c => c.source.id))].filter(id => id !== selected[1 - i]?.source.id);
    const next = candidates[(candidates.indexOf(card.source.id) + 1) % candidates.length];
    return [{ ...card, slot: i, alternate: next === card.source.id ? null : next }];
  });
}
