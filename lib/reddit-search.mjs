import {publicUrl} from './public-web.mjs';

const tradeSub = /^(?:mechmarket|hardwareswap|appleswap|avexchange|photomarket|gamesale|watchexchange|penswap|edc_exchange|homelabsales|mousemarket)$/i;
const tradeTitle = /^\s*(?:\[[A-Z]{2}[- ][A-Z]{2,}\]|\[H\]|\[W\]|WTS\b|WTB\b|WTT\b)/i;
const buyerIntent = /\?|\b(?:worth|good|recommend|vs\.?|versus|compare|comparison|alternative|review|thoughts|advice|help|best|experience|issue|problem|choosing|should i)\b/i;

function cleanText(s, max = 260) {
  return String(s || '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, max);
}

// Public Reddit archive search via PullPush. Best-effort, bounded, fails safely to [].
export async function searchRedditQuestions(company, offerings = [], {signal, fetcher = fetch, timeoutMs = 6000} = {}) {
  const queries = [company && `"${company}"`].filter(Boolean);
  const category = offerings.find(o => o && o.length >= 4 && !/accessories/i.test(o));
  if (category) queries.push(`"${company}" ${category}`);
  const seen = new Set(), results = [];
  let brandSample = 0, directBrandMentions = 0, categorySample = 0, categoryBrandMentions = 0;
  const brandRe = company ? new RegExp(company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;
  const fetchQuery = async q => {
    try {
      const limit = signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
      const url = 'https://api.pullpush.io/reddit/search/submission/?q=' + encodeURIComponent(q) + '&size=15&sort=desc';
      const res = await fetcher(url, {headers: {'User-Agent': 'SalesCommandCenter/1.5.0'}, signal: limit});
      if (!res.ok) return [];
      const json = await res.json();
      return (json.data || []).filter(p =>
        p && typeof p.title === 'string' && typeof p.permalink === 'string' &&
        !tradeSub.test(p.subreddit || '') && !tradeTitle.test(p.title) && !p.over_18
      );
    } catch {
      if (signal?.aborted) throw signal.reason || Error('Research cancelled.');
      return [];
    }
  };
  const [brandBatches, catPosts] = await Promise.all([
    Promise.all(queries.map(fetchQuery)),
    category && brandRe ? fetchQuery(`best ${category}`) : Promise.resolve([])
  ]);
  const cutoffSec = Math.floor(Date.now() / 1000) - 18 * 30 * 24 * 3600;
  for (const posts of brandBatches) {
    if (results.length >= 3) break;
    if (!brandSample && posts.length) {
      brandSample = posts.length;
      directBrandMentions = brandRe ? posts.filter(p => brandRe.test(p.title + ' ' + (p.selftext || ''))).length : posts.length;
    }
    posts.sort((a, b) =>
      Number((b.created_utc || 0) >= cutoffSec) - Number((a.created_utc || 0) >= cutoffSec) ||
      Number(buyerIntent.test(b.title)) - Number(buyerIntent.test(a.title)) ||
      (b.num_comments || 0) - (a.num_comments || 0)
    );
    for (const p of posts) {
      if (results.length >= 3) break;
      const link = publicUrl('https://www.reddit.com' + p.permalink.split('?')[0]);
      if (seen.has(link)) continue;
      seen.add(link);
      const title = cleanText(p.title, 180);
      const body = cleanText(p.selftext, 240);
      if (title.length < 8) continue;
      const createdSec = Number.isFinite(p.created_utc) ? p.created_utc : Math.floor(Date.now() / 1000);
      const created = new Date(createdSec * 1000).toISOString().slice(0, 10);
      results.push({
        subreddit: String(p.subreddit || 'reddit').slice(0, 60),
        title,
        url: link,
        excerpt: body && body !== '[removed]' && body !== '[deleted]' ? body : title,
        date: created,
        year: created.slice(0, 4),
        stale: createdSec < cutoffSec
      });
    }
  }
  if (catPosts.length && brandRe) {
    categorySample = catPosts.length;
    categoryBrandMentions = catPosts.filter(p => brandRe.test(p.title + ' ' + (p.selftext || ''))).length;
  }
  results.metrics = {brandSample, directBrandMentions, category: category || '', categorySample, categoryBrandMentions};
  return results;
}

export function summarizeRedditConsensus(posts, company) {
  if (!Array.isArray(posts) || !posts.length) return '';
  const m = posts.metrics || {};
  const subs = [...new Set(posts.map(p => 'r/' + p.subreddit))].slice(0, 3).join(', ');
  const years = [...new Set(posts.map(p => p.year || String(p.date || '').slice(0, 4)).filter(Boolean))].sort();
  const recency = years.length ? (years.length === 1 ? years[0] : years[0] + '–' + years.at(-1)) : '';
  const staleNote = posts.some(p => p.stale) ? ' Includes threads older than 18 months—confirm current sentiment.' : '';
  const direct = Number.isFinite(m.directBrandMentions) ? `${m.directBrandMentions} of ${m.brandSample} recent brand-search threads (${subs}${recency ? ', ' + recency : ''}) directly named ${company}` : `${posts.length} recent Reddit threads (${subs}${recency ? ', ' + recency : ''}) mentioned ${company}`;
  const catPart = m.category && m.categorySample > 0
    ? ` In ${m.categorySample} recent non-branded “best ${m.category}” buyer threads, ${company} was named ${m.categoryBrandMentions} time${m.categoryBrandMentions === 1 ? '' : 's'}.`
    : '';
  const angle = m.categorySample > 0 && m.categoryBrandMentions === 0
    ? ' Low unbranded Reddit visibility is a clear AEO gap since AI engines frequently cite Reddit in product comparisons.'
    : ' Because AI engines cite Reddit heavily in comparisons, tracking how these threads position the brand is a strong AEO angle.';
  return `Reddit AEO signal: ${direct}.${catPart}${angle}${staleNote} (Sampled anecdotes; validate in discovery.)`;
}
