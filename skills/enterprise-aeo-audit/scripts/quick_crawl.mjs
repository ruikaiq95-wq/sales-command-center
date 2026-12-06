#!/usr/bin/env node
// Fast single-command AEO technical probe for enterprise-aeo-audit Track A.
// Clean literal CLI shape (`node .../quick_crawl.mjs <url>`) so one-time approval applies across domains.

const raw = process.argv[2];
if (!raw) { console.error('Usage: node quick_crawl.mjs <https://domain.com>'); process.exit(2); }
const origin = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw).origin;
const ua = 'Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)';

async function probe(url, timeoutMs = 9000) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': ua }, redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) });
    const text = (await res.text()).slice(0, 600000);
    const cf = res.headers.get('cf-mitigated') || '';
    const xRobots = res.headers.get('x-robots-tag') || '';
    const ld = [...text.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].flatMap(m => {
      try { const j = JSON.parse(m[1]); return Array.isArray(j) ? j.map(x => x?.['@type']).filter(Boolean) : [j?.['@type']].filter(Boolean); }
      catch { return []; }
    });
    const noindex = /noindex/i.test(xRobots) || /<meta[^>]*robots[^>]*noindex/i.test(text);
    const bodyText = text
      .replace(/<(script|style|noscript|svg|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const jsOnlyShell = res.status === 200 && bodyText.length < 150 && /<script\b/i.test(text);
    const hasPrice = /[$€£]\s?\d{1,4}(?:,\d{3})*(?:\.\d{2})?/.test(bodyText);
    return { url, finalUrl: res.url, status: res.status, cf, noindex, ld: [...new Set(ld)], hasPrice, visibleChars: bodyText.length, jsOnlyShell, bytes: text.length, text };
  } catch (e) {
    return { url, status: 0, error: e.message };
  }
}

const [home, robots, sitemap, llms] = await Promise.all([
  probe(origin + '/'),
  probe(origin + '/robots.txt'),
  probe(origin + '/sitemap.xml'),
  probe(origin + '/llms.txt')
]);

const bots = ['OAI-SearchBot', 'GPTBot', 'PerplexityBot', 'ClaudeBot', 'Google-Extended'];
const parseBlocked = txt => {
  const clean = (txt || '').replace(/<(?:!doctype|html)\b[\s\S]*$/i, '');
  return bots.filter(bot => {
    const sec = clean.match(new RegExp(`User-agent:\\s*${bot}[\\s\\S]*?(?=\\nUser-agent:|$)`, 'i'))?.[0] || '';
    return /Disallow:\s*\/\s*(?:\r?\n|$)/i.test(sec);
  });
};
const blockedBots = robots.status === 200 ? parseBlocked(robots.text) : [];

// Check docs./help. subdomains for crawler or noindex mismatches against the main marketing site.
const host = new URL(origin).hostname;
const rootDomain = host.replace(/^www\./i, '');
const subChecks = (!/^(?:docs|help)\./i.test(rootDomain) && rootDomain.includes('.'))
  ? (await Promise.all(['docs', 'help'].map(async sub => {
      const subHost = `${sub}.${rootDomain}`;
      const r = await probe(`https://${subHost}/robots.txt`, 4500);
      if (!r.status) return null;
      const p = await probe(`https://${subHost}/`, 4500);
      return {
        host: subHost,
        robotsStatus: r.status,
        blockedBots: r.status === 200 ? parseBlocked(r.text) : [],
        rootStatus: p.status,
        noindex: p.noindex || undefined
      };
    }))).filter(Boolean)
  : [];

const locs = sitemap.status === 200 ? [...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/gi)].map(m => m[1]) : [];
const productSitemap = locs.find(u => /sitemap_products|product-sitemap/i.test(u));
const nonParts = u => !/extra|parts?|pcb|foam|plate|cable|screw|gasket/i.test(u);
let productUrls = locs.filter(u => /\/products?\//i.test(u) && nonParts(u)).slice(0, 2);
if (!productUrls.length && productSitemap) {
  const psm = await probe(productSitemap);
  const allP = [...(psm.text || '').matchAll(/<loc>([^<]+)<\/loc>/gi)].map(m => m[1]).filter(u => /\/products?\//i.test(u));
  productUrls = allP.filter(nonParts).slice(-2);
  if (!productUrls.length) productUrls = allP.slice(0, 2);
}

const extraPaths = [...new Set([
  ...productUrls,
  origin + '/pricing',
  origin + '/pages/warranty',
  origin + '/pages/warranty-policy',
  origin + '/contact'
])].slice(0, 6);

const sampled = await Promise.all(extraPaths.map(u => probe(u)));
const slim = r => ({ url: r.url, finalUrl: r.finalUrl, status: r.status, cf: r.cf || undefined, noindex: r.noindex || undefined, jsOnlyShell: r.jsOnlyShell || undefined, visibleChars: r.visibleChars, ld: r.ld, hasPrice: r.hasPrice, error: r.error });

console.log(JSON.stringify({
  origin,
  homepage: slim(home),
  robots: { status: robots.status, blockedBots },
  sitemap: { status: sitemap.status, validXml: locs.length > 0, childCount: locs.length },
  llmsTxt: { status: llms.status, validText: llms.status === 200 && !/<(?:!doctype|html)\b/i.test(llms.text || '') && (llms.text || '').trim().length >= 20 },
  ...(subChecks.length ? { subdomains: subChecks } : {}),
  sampledPages: sampled.map(slim)
}, null, 2));
