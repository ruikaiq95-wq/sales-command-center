import {demoCapability} from '../lib/opportunity-report.mjs';

export const escape = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function sourceLink(url,title) {
  try {
    const u=new URL(url);
    if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return '<a href="'+escape(u.href)+'" target="_blank" rel="noopener noreferrer">'+escape(title)+'</a>';
  } catch { /* Preserve a label if the stored link is damaged. */ }
  return escape(title);
}
const e=escape;
const panel=(title,body,cls='')=>'<section class="panel '+cls+'"><h2>'+e(title)+'</h2>'+body+'</section>';
export const sourceRefs=(b,ids)=>b.sources.filter(s=>ids.includes(s.id)).map(s=>sourceLink(s.url,'Source')).join(' · ');

const nonCategoryUi = /\b(?:studio|studios|atelier|foundry|collective|workshop|collab(?:oration)?s?|spare\s+parts|extras?|add[- ]?ons?|replacements?|integrations?|connectors?|plugins?)\s*$|\bparts\s*$|^\d+\s*%|[.!?:]$|^(?:startups?|enterprises?|founders?|teams?|agencies|small businesses?|mid-?market|developers?|investors?|customers?|case studies|resources?|templates?|changelog|docs|documentation|security|trust center|status|community|forum|academy|university|podcasts?|webinars?|events?|partners?|marketplace|company|leadership|features?|capabilities|overview|sales|marketing|engineering|finance|operations|revops|product|design)$|\b(?:and less|and up|or less|or more|under\s*[$€£]\d+|over\s*[$€£]\d+|by (?:size|layout|color|price|brand|model|type))\b/i;
export const isTrueCategory = label => typeof label === 'string' && label.trim().length >= 2 && !nonCategoryUi.test(label.trim());

function scorecardImpact(area, working, needs) {
  const a = String(area || '').toLowerCase();
  const w = String(working || '');
  const n = String(needs || '');
  if (/technical|crawl/.test(a)) {
    return {
      goodImpact: /json-ld|price|pricing|product/i.test(w)
        ? 'More accurate product specs & pricing reported by AI'
        : 'Pages stay eligible to be cited in AI answers',
      fixRisk: /429|403|cf-mitigated|block|throttle/i.test(n)
        ? 'AI crawlers skip pages and recommend competitors with cleaner access'
        : /draft|duplicate|404|0 json-ld|organization|schema/i.test(n)
          ? 'AI pulls outdated drafts or cites third-party sources instead of yours'
          : 'New launches and policies take longer to surface accurately in AI'
    };
  }
  if (/branded|accuracy|entity/.test(a)) {
    return {
      goodImpact: 'Higher buyer trust and more accurate AI policy/pricing answers',
      fixRisk: /clone|lookalike|dead|split|\.shop|\.eu|\.au/i.test(n)
        ? 'AI quotes wrong refund/warranty rules or sends buyers to unofficial sites'
        : /self-only|zero rivals|comparison/i.test(n)
          ? 'AI relies on third-party reviews instead of your positioning when buyers compare rivals'
          : 'AI hallucinates outdated specs or policies, creating avoidable support tickets'
    };
  }
  if (/off-site|authority|social|citation/.test(a)) {
    return {
      goodImpact: 'Stronger AI recommendations on enthusiast & specific buyer prompts',
      fixRisk: 'AI defaults to recommending competitors on broader mainstream buyer prompts'
    };
  }
  return { goodImpact: '', fixRisk: '' };
}

function scorecardOutcomes(area, working, needs) {
  const a = String(area || '').toLowerCase();
  const w = String(working || '');
  const n = String(needs || '');
  if (/technical|crawl/.test(a)) {
    const good = /robots\.txt/i.test(w) && /json-ld|product/i.test(w)
      ? 'AI bots can crawl the store and read live product pricing/specs directly.'
      : /robots\.txt/i.test(w)
        ? 'AI search crawlers are allowed in without a blanket robots.txt block.'
        : 'Core storefront pages remain publicly reachable to AI crawlers.';
    const fix = /429|rate[- ]?limit|403|cf-mitigated/i.test(n)
      ? 'Crawl throttling and missing policy/brand schema cause AI to skip catalog updates or pull policy facts from elsewhere.'
      : /0 json-ld|homepage.*json-ld|404/i.test(n)
        ? 'Missing brand/policy schema and broken links push AI engines to cite third-party sites instead of yours.'
        : 'Crawl friction reduces how reliably AI engines index new launches and official policies.';
    return { good, fix };
  }
  if (/branded|accuracy|entity/.test(a)) {
    const good = /pricing|plain-html|about/i.test(w)
      ? 'Plain-HTML pricing and brand pages give AI accurate specs whenever it hits the official site.'
      : 'First-party product details are readable directly in HTML.';
    const fix = /clone|split|lookalike|\.shop|\.au|separate/i.test(n)
      ? 'Lookalike or split domains plus policy/currency drift lead AI to quote wrong refund rules or send buyers to unofficial sites.'
      : 'Inconsistent brand or policy details trigger AI hallucinations and avoidable support tickets.';
    return { good, fix };
  }
  if (/off-site|authority|social|citation/.test(a)) {
    const good = /reddit|youtube|praise|grassroots/i.test(w)
      ? 'Strong Reddit and YouTube praise already drives AI discovery on niche and enthusiast buyer prompts.'
      : 'Community mentions give AI a live social signal for category discussions.';
    const fix = /omitted|rtings|pc gamer|tom's guide|roundup|zero comparison/i.test(n)
      ? 'Missing from mainstream roundups and comparison pages limits discovery to niche threads—leaving broader buyer prompts to rivals.'
      : 'Thin third-party roundup coverage weakens cross-source consensus on broader unbranded prompts.';
    return { good, fix };
  }
  return null;
}

function broadenOpener(q, company, primaryOffer = 'core products', rivalNames = 'category rivals') {
  const isHyperSpecific = /\b(?:cloudflare|sitemap|403|404|429|json-ld|robots\.txt|via|vial|qk config|rate[- ]limit|186|[a-z0-9-]+\.(?:shop|com|au|store|cn))\b/i.test(q);
  if (!isHyperSpecific) return q;
  if (/lookalike|clone|domain|warranty|return|pricing|currency|refund|misinfo|wrong|\.(?:shop|com|au|store|cn)/i.test(q)) {
    return `When prospects research ${company} through ChatGPT or Perplexity today, how confident are you that AI pulls accurate pricing, policies, and your official site?`;
  }
  if (/cloudflare|rate[- ]limit|sitemap|crawler|robots|403|404|429|throttle|schema|json-ld/i.test(q)) {
    return `Has your team checked whether AI search engines can reliably crawl and read your product and support pages, or is that still mostly a black box?`;
  }
  if (/roundup|capture|don't know|unbranded|listicle|rtings|reddit|discover/i.test(q)) {
    return `When buyers don't already know ${company} by name and ask AI for the best ${primaryOffer}, how are you showing up next to ${rivalNames} today?`;
  }
  if (/hesitate|discord|firmware|compare|deciding between|alternative|via|software/i.test(q)) {
    return `When buyers are weighing ${company} against ${rivalNames} before buying, where do they usually get stuck—and what happens when they ask AI to compare you?`;
  }
  return q;
}

export function pillarSlug(text) {
  return String(text || '').toLowerCase().replace(/^\d+\.\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function markdownToHtml(md) {
  const inline = s => escape(s)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label, url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  const splitOutcome = (raw, label) => {
    const cleaned = String(raw || '').replace(/<br\s*\/?>/gi, ' ').trim();
    const re = new RegExp(`(?:^|\\s)(?:\\*{1,2})?${label}:(?:\\*{1,2})?\\s*([\\s\\S]+)$`, 'i');
    const m = cleaned.match(re);
    if (!m) return { body: cleaned, outcome: '' };
    return { body: cleaned.slice(0, m.index).trim(), outcome: m[1].replace(/^\*+|\*+$/g, '').trim() };
  };
  const conciseCell = raw => {
    const parts = String(raw || '').split(/;\s+/).map(p => p.trim()).filter(Boolean);
    if (parts.length <= 2) return inline(raw);
    const top = parts.slice(0, 2).join('; ') + '.';
    const rest = parts.slice(2).join('; ');
    return `${inline(top)}<details class="more-proof"><summary>+ ${parts.length - 2} more issue${parts.length - 2 > 1 ? 's' : ''}</summary><p>${inline(rest)}</p></details>`;
  };
  const lines = String(md || '').split(/\r?\n/);
  const out = [];
  let inList = false, tableRows = [];
  const closeList = () => { if (inList) { out.push('</ul>'); inList = false; } };
  const closeTable = () => {
    if (!tableRows.length) return;
    const [head, ...body] = tableRows;
    const isScorecard = head.length === 3 && /area/i.test(head[0]) && /working/i.test(head[1]) && /improvement|needs/i.test(head[2]);
    const headHtml = head.map(c => `<th>${inline(c)}</th>`).join('');
    const bodyHtml = body.map(r => {
      const slug = pillarSlug(String(r[0] || '').replace(/\*+/g, ''));
      if (isScorecard) {
        const c2 = splitOutcome(r[1], 'Why it helps');
        const c3 = splitOutcome(r[2], 'Why fix');
        const fallback = (!c2.outcome || !c3.outcome) ? scorecardOutcomes(r[0], c2.body, c3.body) : null;
        const goodText = c2.outcome || fallback?.good || '';
        const fixText = c3.outcome || fallback?.fix || '';
        const impact = scorecardImpact(r[0], c2.body + ' ' + goodText, c3.body + ' ' + fixText);
        const col1 = `<td>${inline(r[0])}</td>`;
        const col2 = `<td>${inline(c2.body)}${goodText ? `<div class="cell-outcome good"><b>Why it helps:</b> ${inline(goodText)}${impact.goodImpact ? `<span class="outcome-impact">Impact: ${e(impact.goodImpact)}</span>` : ''}</div>` : ''}</td>`;
        const col3 = `<td>${conciseCell(c3.body)}${fixText ? `<div class="cell-outcome fix"><b>Why fix:</b> ${inline(fixText)}${impact.fixRisk ? `<span class="outcome-impact">Risk: ${e(impact.fixRisk)}</span>` : ''}</div>` : ''}</td>`;
        return `<tr${slug ? ` data-pillar="${e(slug)}"` : ''}>${col1}${col2}${col3}</tr>`;
      }
      return `<tr${slug ? ` data-pillar="${e(slug)}"` : ''}>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`;
    }).join('');
    out.push('<table' + (isScorecard ? ' class="scorecard-table"' : '') + '><thead><tr>' + headHtml + '</tr></thead><tbody>' + bodyHtml + '</tbody></table>');
    tableRows = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { closeList(); closeTable(); continue; }
    if (/^\|.*\|$/.test(line)) {
      closeList();
      const cols = line.slice(1, -1).split('|').map(c => c.trim());
      if (cols.every(c => /^:?-{2,}:?$/.test(c))) continue;
      tableRows.push(cols);
      continue;
    }
    closeTable();
    if (/^---+$/.test(line)) { closeList(); out.push('<hr>'); continue; }
    const h = line.match(/^(#{1,3})\s+(.+)$/);
    if (h) {
      closeList();
      const tag = 'h' + Math.min(4, h[1].length + 1);
      const slug = pillarSlug(h[2].replace(/\*+/g, ''));
      out.push(`<${tag}${slug ? ` data-pillar="${e(slug)}"` : ''}>${inline(h[2])}</${tag}>`);
      continue;
    }
    const li = line.match(/^(?:[-*]|\d+\.)\s+(.+)$/);
    if (li) { if (!inList) { out.push('<ul>'); inList = true; } out.push(`<li>${inline(li[1])}</li>`); continue; }
    closeList();
    out.push(`<p>${inline(line)}</p>`);
  }
  closeList();
  closeTable();
  return out.join('');
}

function segmentedBarSvg(segments, label) {
  const active = segments.filter(s => s.value > 0);
  const total = active.reduce((sum, s) => sum + s.value, 0);
  if (!total) return '';
  let x = 0;
  const rects = active.map(s => {
    const w = (s.value / total) * 100;
    const rect = `<rect x="${x.toFixed(2)}" y="0" width="${Math.max(w, 0.8).toFixed(2)}" height="10" class="${s.cls}"/>`;
    x += w;
    return rect;
  }).join('');
  const legend = active.map(s =>
    `<span class="chart-key"><i class="dot ${s.cls}" aria-hidden="true"></i><b>${s.value}</b> ${e(s.label)}</span>`
  ).join('');
  return `<div class="chart-block" role="group" aria-label="${e(label)}">` +
    `<div class="chart-head"><span class="chart-title">${e(label)}</span><span class="chart-total">${total} total</span></div>` +
    `<div class="chart-track"><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">${rects}</svg></div>` +
    `<div class="chart-legend">${legend}</div></div>`;
}

export function websiteChecksChart(checks) {
  if (!checks?.length) return '';
  const observed = checks.filter(c => c.status === 'observed').length;
  const check = checks.filter(c => c.status === 'inconclusive').length;
  const missing = checks.filter(c => c.status === 'missing').length;
  const chips = checks.slice(0, 8).map(c => {
    const cls = c.status === 'observed' ? 'seg-green' : c.status === 'missing' ? 'seg-orange' : 'seg-amber';
    return `<span class="signal-chip"><i class="dot ${cls}" aria-hidden="true"></i>${e(c.kind)}</span>`;
  }).join('');
  return '<div class="signal-chart-wrap">' + segmentedBarSvg([
    { value: observed, cls: 'seg-green', label: 'Ready' },
    { value: check, cls: 'seg-amber', label: 'Needs check' },
    { value: missing, cls: 'seg-orange', label: 'Missing / blocked' }
  ], 'Website signal readiness') + `<div class="signal-strip">${chips}</div></div>`;
}

export function promptMixChart(prompts) {
  if (!prompts?.length) return '';
  let problem = 0, comparison = 0, branded = 0, other = 0;
  for (const p of prompts) {
    if (p.branded || /branded|accuracy/i.test(p.stage || '')) branded++;
    else if (/comparison|late-stage|requirement|alternative/i.test(p.stage || '')) comparison++;
    else if (/problem|discovery|category/i.test(p.stage || '')) problem++;
    else other++;
  }
  return segmentedBarSvg([
    { value: problem, cls: 'seg-blue', label: 'Buyer problem (unbranded)' },
    { value: comparison, cls: 'seg-ink', label: 'Late-stage comparison' },
    { value: other, cls: 'seg-green', label: 'Other unbranded' },
    { value: branded, cls: 'seg-orange', label: 'Branded accuracy QA' }
  ], 'Demo prompt coverage mix');
}

export function evidenceChart(b) {
  const items = (b.sections || []).flatMap(s => s.items || []);
  const verified = items.filter(i => i.status === 'verified').length;
  const hypothesis = items.filter(i => i.status === 'hypothesis').length;
  const missing = items.filter(i => i.status === 'missing').length;
  const provided = items.filter(i => i.status === 'provided').length;
  let html = segmentedBarSvg([
    { value: verified, cls: 'seg-green', label: 'Source cited' },
    { value: provided, cls: 'seg-blue', label: 'Supplied' },
    { value: hypothesis, cls: 'seg-amber', label: 'Hypothesis' },
    { value: missing, cls: 'seg-orange', label: 'Open unknown' }
  ], 'Brief evidence breakdown');
  const consensus = (b.sections?.[2]?.items || []).find(i => i.title === 'Reddit user consensus');
  const m = consensus?.text.match(/In (\d+) recent non-branded .*? named (\d+) time/i);
  if (m && Number(m[1]) > 0) {
    const total = Number(m[1]), named = Number(m[2]);
    html += segmentedBarSvg([
      { value: named, cls: 'seg-blue', label: 'Named ' + b.company },
      { value: Math.max(0, total - named), cls: 'seg-muted', label: 'Other brands only' }
    ], 'Observed unbranded Reddit threads (sample only)');
  }
  return html;
}

function donutGaugeSvg(segments, centerValue, centerSub, label) {
  const active = segments.filter(s => s.value > 0);
  const total = active.reduce((sum, s) => sum + s.value, 0);
  if (!total) return '';
  const r = 34, c = 2 * Math.PI * r;
  let offset = 0;
  const arcs = active.map(s => {
    const len = (s.value / total) * c;
    const arc = `<circle cx="44" cy="44" r="${r}" fill="none" stroke-width="9" stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 44 44)" class="arc-${s.cls}"/>`;
    offset += len;
    return arc;
  }).join('');
  return `<div class="donut-wrap" role="img" aria-label="${e(label)}">` +
    `<svg viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="${r}" fill="none" stroke-width="9" class="arc-track"/>${arcs}</svg>` +
    `<div class="donut-center"><strong>${e(centerValue)}</strong><span>${e(centerSub)}</span></div></div>`;
}

function parseDeepPillars(md) {
  if (!md || typeof md !== 'string') return null;
  // Path 1: Audit Scorecard table (Area | Working | Needs Improvement)
  const scMatch = md.match(/(?:^|\n)##\s+(?:\d+\.\s*)?Audit Scorecard[^\n]*\n([\s\S]*?)(?=\n##\s|$)/i);
  if (scMatch?.[1]) {
    const rows = [];
    for (const raw of scMatch[1].split(/\r?\n/)) {
      const line = raw.trim();
      if (!/^\|.*\|$/.test(line)) continue;
      const cols = line.slice(1, -1).split('|').map(c => c.trim());
      if (cols.length < 3 || cols.every(c => /^:?-{2,}:?$/.test(c)) || /^area$/i.test(cols[0].replace(/\*+/g, ''))) continue;
      const area = cols[0].replace(/\*+/g, '').trim();
      const countItems = cell => Math.max(1, cell.split(/;\s+|\n|•/).map(s => s.trim()).filter(s => s.length >= 12).length);
      const working = countItems(cols[1]);
      const gaps = countItems(cols[2]);
      rows.push({ area, working, gaps });
    }
    if (rows.length >= 2) return { kind: 'scorecard', rows };
  }
  // Path 2: Separate Technical / Branded Accuracy / Off-Site sections
  const pillars = [
    ['Technical & Crawlability', 'Technical\\s*(?:&|and)\\s*Crawlability'],
    ['Branded Accuracy & Entity', 'Branded\\s+Accuracy'],
    ['Off-Site Citations & Gaps', 'Off-Site\\s+(?:Citation|Authority)']
  ];
  const counts = [];
  for (const [label, re] of pillars) {
    const m = md.match(new RegExp(`(?:^|\\n)##\\s+(?:\\d+\\.\\s*)?${re}[^\\n]*\\n([\\s\\S]*?)(?=\\n##\\s|$)`, 'i'));
    if (!m?.[1]) continue;
    const body = m[1];
    const bullets = (body.match(/^\s*(?:[-*]|\d+\.)\s+\S+/gm) || []).length;
    const tableRows = (body.match(/^\|[^|\n]+\|[^|\n]+\|/gm) || []).filter(r => !/^\|[\s:-]+\|/.test(r)).length;
    const findings = Math.max(bullets, Math.max(0, tableRows - 1));
    if (findings > 0) counts.push({ area: label, findings });
  }
  if (counts.length >= 2) return { kind: 'findings', rows: counts };
  return null;
}

export function summaryImpactGraphs(b, deep) {
  const cards = [];
  const checks = b.websiteChecks || [];
  const md = b.deepAudit?.status === 'complete' ? (b.deepAudit.markdown || '') : '';
  const has403 = /\b403\b|cf-mitigated/i.test(md);
  const has429 = /\b429\b|rate[- ]limit/i.test(md);
  const has404 = /\b404\b/i.test(md);

  // 1. Technical Crawl Readiness Donut (strict gate: >= 4 real checks)
  if (checks.length >= 4) {
    const observed = checks.filter(c => c.status === 'observed').length;
    const check = checks.filter(c => c.status === 'inconclusive').length;
    const missing = checks.filter(c => c.status === 'missing').length;
    const blockers = checks.filter(c => c.status !== 'observed').map(c => ({ kind: c.kind, status: c.status }));
    if (has403) blockers.push({ kind: 'Subpath 403 block', status: 'missing' });
    if (has429) blockers.push({ kind: 'Cloudflare 429 burst', status: 'inconclusive' });
    if (has404) blockers.push({ kind: 'Indexed 404 pages', status: 'missing' });
    const donut = donutGaugeSvg([
      { value: observed, cls: 'green' },
      { value: check, cls: 'amber' },
      { value: missing, cls: 'orange' }
    ], `${observed}/${checks.length}`, 'checks ok', `Technical readiness ${observed} of ${checks.length} checks passed`);
    const detailChips = blockers.length
      ? blockers.slice(0, 4).map(x => `<span class="signal-chip"><i class="dot ${x.status === 'missing' ? 'seg-orange' : 'seg-amber'}" aria-hidden="true"></i>${e(x.kind)}</span>`).join('')
      : `<span class="signal-chip"><i class="dot seg-green" aria-hidden="true"></i>No homepage crawl blockers</span>`;
    cards.push(`<article class="impact-card"><div class="chart-head"><span class="chart-title">AI technical readiness</span><span class="chart-total">${checks.length} signals</span></div>` +
      `<div class="donut-row">${donut}<div class="donut-meta"><p class="impact-lead">${missing > 0 ? `${missing} missing signal${missing > 1 ? 's' : ''} hurting AI citation clarity.` : blockers.length ? `Homepage passes, but Deep Audit flagged crawl friction.` : `Core homepage crawl signals passed.`}</p><div class="signal-strip">${detailChips}</div></div></div></article>`);
  }

  // 2. Deep Audit 3-Pillar Gap Breakdown (strict gate: complete Deep Audit with >= 2 structured pillars)
  const pillars = parseDeepPillars(md);
  if (pillars) {
    if (pillars.kind === 'scorecard') {
      const bars = pillars.rows.map(r => {
        const tot = r.working + r.gaps;
        const wOk = (r.working / tot) * 100;
        const wGap = (r.gaps / tot) * 100;
        const slug = pillarSlug(r.area);
        return `<button type="button" class="pillar-row pillar-link" data-jump-pillar="${e(slug)}"><div class="pillar-head"><b>${e(r.area)}</b><span>${r.gaps} gap${r.gaps > 1 ? 's' : ''} · ${r.working} working <em aria-hidden="true">→</em></span></div>` +
          `<div class="chart-track"><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width="${wGap.toFixed(1)}" height="10" class="seg-orange"/><rect x="${wGap.toFixed(1)}" y="0" width="${wOk.toFixed(1)}" height="10" class="seg-green"/></svg></div></button>`;
      }).join('');
      cards.push(`<article class="impact-card"><div class="chart-head"><span class="chart-title">Deep Audit · Gap vs. Strength by Pillar</span><span class="chart-total no-print">Click to view gaps</span></div>` +
        `<div class="pillar-list">${bars}</div>` +
        `<div class="chart-legend"><span class="chart-key"><i class="dot seg-orange" aria-hidden="true"></i>Verified gaps to pitch</span><span class="chart-key"><i class="dot seg-green" aria-hidden="true"></i>Working today</span></div></article>`);
    } else {
      const max = Math.max(1, ...pillars.rows.map(r => r.findings));
      const bars = pillars.rows.map((r, idx) => {
        const w = Math.max(12, (r.findings / max) * 100);
        const cls = idx === 0 ? 'seg-orange' : idx === 1 ? 'seg-amber' : 'seg-blue';
        const slug = pillarSlug(r.area);
        return `<button type="button" class="pillar-row pillar-link" data-jump-pillar="${e(slug)}"><div class="pillar-head"><b>${e(r.area)}</b><span>${r.findings} verified finding${r.findings > 1 ? 's' : ''} <em aria-hidden="true">→</em></span></div>` +
          `<div class="chart-track"><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width="${w.toFixed(1)}" height="10" class="${cls}"/></svg></div></button>`;
      }).join('');
      cards.push(`<article class="impact-card"><div class="chart-head"><span class="chart-title">Deep Audit · Verified Findings by Pillar</span><span class="chart-total no-print">Click to view gaps</span></div><div class="pillar-list">${bars}</div></article>`);
    }
  }

  // 3. AI Crawler Access Matrix (strict gate: real AI crawlers check present)
  const aiBotCheck = checks.find(c => c.kind === 'AI crawlers');
  if (aiBotCheck) {
    const bots = [
      ['OAI-SearchBot', 'ChatGPT Search'],
      ['GPTBot', 'OpenAI Training'],
      ['PerplexityBot', 'Perplexity'],
      ['ClaudeBot', 'Claude'],
      ['Google-Extended', 'Google AI']
    ];
    const blockedMatch = aiBotCheck.detail.match(/Blocked in robots\.txt:\s*([^.]+)/i)?.[1] || '';
    const rows = bots.map(([id, name]) => {
      const isBlocked = new RegExp(`\\b${id}\\b`, 'i').test(blockedMatch);
      const isCaveat = !isBlocked && (has403 || has429) && ['OAI-SearchBot', 'PerplexityBot', 'ClaudeBot'].includes(id);
      const cls = isBlocked ? 'pill-orange' : isCaveat ? 'status-inconclusive' : 'pill-green';
      const state = isBlocked ? 'Blocked' : isCaveat ? (has403 ? '403 subpath' : '429 bursts') : 'Allowed';
      return `<div class="bot-row"><span><b>${e(name)}</b> <small>${e(id)}</small></span><span class="pill ${cls}">${state}</span></div>`;
    }).join('');
    cards.push(`<article class="impact-card"><div class="chart-head"><span class="chart-title">AI crawler access</span><span class="chart-total">5 engines checked</span></div><div class="bot-matrix">${rows}</div></article>`);
  }

  // 4. Unbranded Reddit Category Mention Gauge (strict gate: >= 3 unbranded threads observed)
  const consensus = (b.sections?.[2]?.items || []).find(i => i.title === 'Reddit user consensus');
  const m = consensus?.text.match(/In (\d+) recent non-branded .*? named (\d+) time/i);
  if (m && Number(m[1]) >= 3) {
    const total = Number(m[1]), named = Number(m[2]), missed = Math.max(0, total - named);
    const pct = Math.round((named / total) * 100);
    const donut = donutGaugeSvg([
      { value: named, cls: 'blue' },
      { value: missed, cls: 'orange' }
    ], `${pct}%`, `${named}/${total}`, `${b.company} named in ${named} of ${total} unbranded Reddit threads`);
    cards.push(`<article class="impact-card"><div class="chart-head"><span class="chart-title">Unbranded Reddit visibility</span><span class="chart-total">Sample of ${total} threads</span></div>` +
      `<div class="donut-row">${donut}<div class="donut-meta"><p class="impact-lead">${named === 0 ? `<b>${e(b.company)}</b> appeared in <b>0 of ${total}</b> recent unbranded category threads.` : `<b>${e(b.company)}</b> was named in <b>${named} of ${total}</b> recent unbranded category threads.`}</p><small>Observed Reddit sample only — validate full AI visibility in ChatFeatured.</small></div></div></article>`);
  }

  if (!cards.length) return '';
  return `<div class="summary-charts">${cards.join('')}</div>`;
}

export function identityInfo(b) {
  const i=b.identity;
  if(!i)return '<p class="identity-state caution">Identity not checked · earlier brief</p>';
  return '<p class="identity-state '+(i.state==='supported'?'supported':'caution')+'">Identity '+e(i.state)+(b.origin==='example'?' · example':'')+'</p>'+
    '<details class="provenance"><summary>Identity evidence</summary><p>'+e(i.reason)+'</p><p>Submitted '+e(i.originalInput||i.submitted)+' · Resolved '+e(i.resolved||'Unavailable')+' · Approved '+e(i.approved||'Pending')+'</p><p>Canonical claim '+e(i.canonical||'Not supplied')+' · Checked '+e(i.checkedAt)+'</p>'+
    i.evidence.map(v=>'<p>'+sourceLink(v.url,'Source')+' · '+e(v.excerpt)+'</p>').join('')+
    (i.candidates.length?'<p>Unconfirmed candidates · '+i.candidates.map(u=>sourceLink(u,'Source')).join(', ')+'</p>':'')+'</details>';
}
export function channelBar(report,selected) {
  return '<div class="channel-bar" role="group" aria-label="Buyer channel">'+report.channels.map(c=>{
    const enabled=report.visible.includes(c),name=c.channel;
    return enabled?'<button type="button" class="channel '+name+'" data-channel="'+name+'" aria-pressed="'+(name===selected)+'">'+name+' · '+e(c.status)+'</button>':
      '<span class="channel-label">'+name+' · '+e(c.status)+'</span>';
  }).join('')+'</div>';
}
export function checksMarkup(checks) {
  return checks.length?checks.map(c=>'<article class="table-row"><div><b>'+e(c.kind)+'</b><span class="pill status-'+e(c.status)+'">'+e(c.status)+'</span></div><p>'+e(c.detail)+'</p><small>'+sourceLink(c.url,'Source')+' · '+e(c.checkedAt)+(c.httpStatus?' · HTTP '+c.httpStatus:'')+'</small></article>').join(''):'<p>Not checked. Recheck the official website to collect a dated snapshot.</p>';
}
export function runDetails(b) {
  const r=b.researchRun;
  const prep=b.preparation;
  const local=prep?'<p><b>'+e(prep.method==='ollama'?'On-device AI · '+prep.model:'Local rules')+'</b> · '+e(prep.detail)+'</p><p>Initial brief · Local · '+e(prep.elapsedMs)+' ms preparation</p>'+
    (prep.method==='ollama'?'<p>Local input / output tokens · '+e(prep.inputTokens??'Unknown')+' / '+e(prep.outputTokens??'Unknown')+' · Inference '+e(prep.inferenceMs??'Unknown')+' ms</p>':''):'';
  const deepNote=b.deepAudit?.status==='complete'?'<p><b>Antigravity Deep Audit</b> · Completed '+e(new Date(b.deepAudit.updatedAt).toLocaleString())+'</p>':'';
  if(!r)return (local+deepNote)||'<p>Opening this brief runs locally with no external calls.</p>';
  const fields=[['Mode',r.mode],['Provider',r.provider],['Reported model',r.reportedModel],['Requested effort',r.requestedEffort],['Configured effort',r.effort],['Reported effort',r.reportedEffort],['Input tokens',r.input],['Cached input tokens',r.cachedInput],['Output tokens',r.output],['Reasoning tokens',r.reasoning],['Completed search actions',r.searches],['Duration (ms)',r.elapsedMs],['Prompt version',r.promptVersion],['Prompt characters',r.promptLength],['Cached product facts',r.cacheHits],['Sources',r.sourceCount],['Started',r.started],['Finished',r.ended],['Run status',r.status]];
  return local+deepNote+'<dl class="metrics-list">'+fields.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+e(v??'Not reported')+'</dd></div>').join('')+'</dl>';
}

export const promptNote = 'Proposed prompts for validation in ChatFeatured; this report does not measure AI visibility.';

export function sourceDetails(s) {
  return [s.publisher, s.published && 'Published ' + s.published, 'Accessed ' + s.accessed, s.scope].filter(Boolean).join(' · ');
}

function capabilityMarkup(b,p,products) {
  const match = demoCapability(p, products, b.websiteChecks);
  if (!match) return '<p>Confirm a current ChatFeatured capability for this question before the demo.</p>';
  const {fact,why} = match;
  return '<p><b>' + e(fact.title) + '</b> · ' + e(why) + '</p><small>' + e(fact.claim) + ' ' +
    e(fact.scope) + ' ' + sourceLink(fact.url,'Source') + '</small>';
}

export function demoMarkup(b,c,products) {
  if (!c.lead) return '<p>Confirm a supported buying question in discovery.</p>';
  const checks = b.websiteChecks || [];
  const missingSignals = ['JSON-LD', 'Sitemap'].filter(k => checks.find(x => x.kind === k)?.status === 'missing');
  const rivals = (c.competitors || []).slice(0, 2).map(r => r.name).join(' & ') || 'category rivals';
  const primary = c.offerings?.[0] || c.lead.offering;
  const step2 = missingSignals.length
    ? `Address missing ${missingSignals.join(' and ')} signals so AI crawlers can parse and cite ${b.company}’s pages.`
    : `Audit ${b.company}’s ${primary} pages for clear specs, comparisons, and policies that AI engines cite.`;
  return '<p>' + e(c.lead.text) + '</p>' + capabilityMarkup(b,c.lead,products) +
    '<ol class="aeo-plan"><li><b>Track (Multi-Engine):</b> Baseline ' + e(b.company) + ' vs. ' + e(rivals) + ' across ChatGPT, Gemini, Claude, Perplexity & Google AI on high-intent prompts.</li>' +
    '<li><b>Optimize & Publish:</b> ' + e(step2) + ' Turn citation and Reddit gaps into targeted content (or run workflows via ChatFeatured’s MCP server).</li>' +
    '<li><b>Prove ROI:</b> Track dated, verifiable citation wins (pages cited, rivals overtaken) in a progress log built for leadership renewals.</li></ol>' +
    '<p>Ask the buyer · What verifiable win from a live multi-engine audit would make a follow-up worthwhile?</p>';
}

function renderPromptRow(b, p, idx, products) {
  const tone = p.branded ? 'pill-orange' : /comparison|late-stage|requirement/i.test(p.stage) ? 'pill-ink' : 'pill-blue';
  return '<article class="prompt-row"><div class="row-head"><span class="pill ' + tone + '">' +
    e(p.channel + ' · ' + p.stage) + '</span><span class="caption">' + (p.branded ? 'Accuracy QA' : 'Unbranded discovery') + '</span></div><h3>' + e(p.text) + '</h3><p>' +
    e(p.rationale) + '</p><small>' + e([p.buyer,p.offering,p.branded?'Branded':'Non-branded',p.geography,p.priority].filter(Boolean).join(' · ')) +
    '</small>' + (products ? capabilityMarkup(b,p,products) : '') + '<div class="row-head">' + sourceRefs(b,p.sources) +
    ' <button class="copy" data-copy="' + e(p.text) + '" type="button">Copy prompt ' + (idx+1) + '</button></div></article>';
}

export function promptList(b,c,limit=12,products) {
  return c.prompts.slice(0,limit).map((p,i) => renderPromptRow(b,p,i,products)).join('') ||
    '<p>Confirm the buyer and offering before proposing a question.</p>';
}

function compactPromptList(b, c, products) {
  const all = c.prompts.slice(0, 12);
  if (!all.length) return '<p>Confirm the buyer and offering before proposing a question.</p>';
  const seenStages = new Set();
  const featured = [], overflow = [];
  all.forEach((p, idx) => {
    const key = (p.stage || 'general').toLowerCase();
    if (!seenStages.has(key)) {
      seenStages.add(key);
      featured.push({ p, idx });
    } else {
      overflow.push({ p, idx });
    }
  });
  const topHtml = featured.map(({ p, idx }) => renderPromptRow(b, p, idx, products)).join('');
  if (!overflow.length) return topHtml;
  const restHtml = overflow.map(({ p, idx }) => renderPromptRow(b, p, idx, products)).join('');
  return topHtml + '<details class="more-prompts"><summary>Show all ' + all.length + ' prompts (+' + overflow.length + ' more)</summary>' + restHtml + '</details>';
}

export function competitorTable(b,rows) {
  if (!rows?.length) return '<p>No sourced overlap mapped to a product family and buyer channel.</p>';
  const counts = rows.map(r => r.overlaps.reduce((n, o) => n + o.offerings.length, 0));
  const max = Math.max(1, ...counts);
  return '<table><thead><tr><th scope="col">Alternative</th><th scope="col">Offering overlap</th><th scope="col">Evidence</th></tr></thead><tbody>' +
    rows.map((r, idx) => {
      const w = Math.max(14, Math.round((counts[idx] / max) * 100));
      const bar = `<div class="mini-bar" aria-hidden="true"><svg viewBox="0 0 100 6" preserveAspectRatio="none"><rect x="0" y="0" width="100" height="6" class="seg-track"/><rect x="0" y="0" width="${w}" height="6" class="seg-blue"/></svg></div>`;
      return '<tr><th scope="row">' + e(r.name) + '<br><small>' + e(r.relationship) + '</small></th><td>' +
        bar + r.overlaps.map(o => '<span class="pill ' + (o.channel === 'B2B' ? 'pill-green' : 'pill-blue') + '">' + e(o.channel) + '</span> ' + e(o.offerings.join(', '))).join('<br>') +
        '</td><td>' + e(r.reason) + '<br><small>' + sourceRefs(b,r.sources) + '</small></td></tr>';
    }).join('') + '</tbody></table>';
}

export function channelQuestions(report) {
  return report.channels.filter(c => c.status === 'plausible').map(c =>
    '<p><b>' + e(c.channel) + ' · validate in discovery</b> ' +
    e(c.unknowns[0] || (c.channel === 'B2B' ? 'Can an organization purchase directly through a commercial program?' :
      'Can an individual buy directly from the company?')) + '</p>').join('');
}

export function reportMarkup(b,r,selected,library,products,marketCard,hypothesisMarkup) {
  if (r.blocked) return panel('Identity review required',identityInfo(b) +
    '<p>Confirm the company and its business activity before using commercial conclusions.</p><button data-correct type="button">Check a corrected website</button>','review-warning');
  const tile = (label,value,tone='') => '<div class="kpi-tile ' + tone + '"><small>' + label + '</small><strong>' + e(value) + '</strong></div>';
  const focus = r.visible.find(c => c.channel === selected);
  let insight = '';
  if (focus?.lead) {
    insight = '<p><b>' + e(focus.channel + ' · ' + focus.lead.offering) + '</b> ' +
      e(focus.hypothesis.moment || focus.lead.rationale) + ' ' + sourceRefs(b,focus.lead.sources) + '</p>';
  }
  const da = b.deepAudit;
  const deepReport = da?.status === 'complete' ? parseDeepAudit(da.markdown) : null;
  const deepRunningBanner = da?.status === 'running'
    ? '<section class="panel deep-running"><h2>Deep Audit · Running in Antigravity…</h2><p>Started ' + e(new Date(da.updatedAt).toLocaleTimeString()) + '. Running 3 parallel tracks (per-path crawler check, off-site roundup &amp; Reddit gaps, branded accuracy). This report will upgrade automatically as soon as it finishes (~1.5–3 min).</p></section>'
    : '';
  const sourceBadge = deepReport
    ? '<span class="pill pill-yellow">Deep Audit synced</span>'
    : '<span class="pill pill-dark-muted">Local model brief</span>';
  let out = '<header class="report-title"><p class="eyebrow">AEO Opportunity Report</p><h2>' + e(b.company) + '</h2><p>' +
    e(b.identity?.activity || b.sections[0].items.find(i => i.status === 'verified')?.text || 'Business category to confirm.') + '</p><small>' +
    e(b.identity?.approved || b.website) + ' · Research evidence ' + e(r.researchDate || 'Undated') + (selected ? ' · Selected channel ' + e(selected) : '') + '</small></header>' +
    deepRunningBanner +
    panel('Call-ready executive hook',
      '<div class="row-head">' + sourceBadge + identityInfo(b) + '</div>' +
      (deepReport?.verdict ? '<p class="verdict-lead">' + deepReport.verdict + '</p>' : '') +
      (deepReport?.aeQuestions?.length ? '<p class="opener-heading">Conversational openers</p><ul class="opener-list">' + [...new Set(deepReport.aeQuestions.map(q => broadenOpener(q, b.company, focus?.offerings?.[0] || 'core products', (focus?.competitors || []).slice(0, 2).map(x => x.name).join(' & ') || 'category rivals')))].slice(0, 3).map(q => '<li>' + e(q) + '</li>').join('') + '</ul>' : '') +
      insight + '<p class="scope-note">' + e(promptNote) + '</p>' + channelQuestions(r) +
      (b.coverageNote ? '<p>' + e(b.coverageNote) + '</p>' : '') +
      (!r.visible.length ? '<p>Confirm who purchases the offering before choosing a demo question.</p>' : ''),'insight') +
    '<div class="overview-tiles">' +
      tile('Buyer channels',r.visible.map(c=>c.channel).join(' + ') || 'Unknown','tone-blue') +
      tile('Proposed prompts',deepReport?.prompts?.length || r.visible.reduce((n,c)=>n+c.prompts.length,0),'tone-ink') +
      tile('Website checks',r.checks.length || 'Not checked','tone-green') +
      tile('Report depth',deepReport ? 'Deep Audit' : da?.status === 'running' ? 'Running…' : 'Local AI', deepReport ? 'tone-yellow' : '') +
    '</div>' +
    (r.checks.length ? '<section class="panel chart-panel">' + websiteChecksChart(r.checks) + '</section>' : '') +
    channelBar(r,selected);
  for (const c of r.visible) {
    const offeringsList = (c.offerings.filter(isTrueCategory).length ? c.offerings.filter(isTrueCategory) : c.offerings).slice(0, 6).join(', ');
    const whyOpportunity = c.channel === 'B2C'
      ? `${b.company} sells ${offeringsList} directly to ${c.buyers.join(', ')} (${c.salesMotion || 'direct consumer purchasing'}). Because shoppers in this category ask AI assistants to compare specs, tradeoffs, and competing brands before visiting a product page, showing up accurately in AI answers directly shapes who makes the shortlist.`
      : `${b.company} supplies ${offeringsList} to ${c.buyers.join(', ')} (${c.salesMotion || 'commercial purchasing'}). Organizational buyers ask AI assistants to shortlist vendors and verify requirements before ever booking a demo, making AI search visibility critical during early evaluation.`;
    const uniqueCitations = [...new Map(c.evidence.flatMap(f => f.citations).map(s => [s.id, s])).values()].slice(0, 3);
    const evidenceDetails = uniqueCitations.length
      ? '<details class="provenance"><summary>Supporting official pages (' + uniqueCitations.length + ')</summary><p>' +
        uniqueCitations.map(s => sourceLink(s.url, 'Source')).join(' · ') + '</p></details>'
      : '';
    const activePrompts = deepReport?.prompts?.length
      ? deepReport.prompts.map(dp => ({
          channel: c.channel,
          stage: dp.stage,
          text: dp.text,
          branded: dp.branded,
          buyer: c.buyers[0],
          offering: c.offerings[0] || b.company,
          geography: '',
          rationale: dp.branded ? 'Accuracy check only — keep out of discovery score.' : 'Deep Audit call-ready buyer prompt (unbranded).',
          priority: dp.branded ? 'Branded fact-check' : 'Deep Audit prompt',
          sources: c.sources.slice(0, 1)
        }))
      : c.prompts;
    const promptChannel = {...c, prompts: activePrompts};
    const deepBridgeHtml = deepReport?.bridge?.length
      ? '<h3>How ChatFeatured closes the loop here</h3><ul>' + deepReport.bridge.map(item => '<li>' + item + '</li>').join('') + '</ul>'
      : '';
    const aeoRelevance = '<p><b>Why AEO matters for ' + e(b.company) + ' (' + e(c.channel) + '):</b> Buyers comparing ' + e(offeringsList || 'this category') +
      ' increasingly get a single AI shortlist before clicking any website. ' +
      (deepReport?.hooks?.length
        ? 'Your Deep Audit uncovered concrete blind spots you can bring up conversationally on minute one:</p><ol>' + deepReport.hooks.map(h => '<li>' + h + '</li>').join('') + '</ol><p class="hint">Full technical URLs, scorecard &amp; off-site findings appear below in <b>Technical Deep Audit Tear-Down</b>.'
        : 'Use the call to confirm how ' + e(b.company) + ' tracks AI citations across ChatGPT, Gemini, Claude, and Perplexity today—and where rivals are winning instead.') + '</p>';
    out += '<div class="report-channel ' + (c.channel === selected ? 'selected' : 'print-only') + '">' +
      panel(c.channel + ' opportunity', '<p>' + e(whyOpportunity) + '</p>' +
        '<p><b>Core categories:</b> ' + e(offeringsList || 'Confirm in discovery') + '</p>' + evidenceDetails, 'opportunity-panel panel-wide') +
      panel('AEO relevance & call angle', aeoRelevance, 'market-panel') +
      panel('Competitive context',(c.competitors.length ? competitorTable(b,c.competitors) : '') +
        (deepReport?.competitors?.length
          ? (() => {
              const baseComp = s => s.toLowerCase().replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
              const extra = deepReport.competitors.filter(dc => !c.competitors.some(lc => baseComp(lc.name) === baseComp(dc.name)));
              return extra.length ? (c.competitors.length ? '<h3>Additional live rivals observed in Deep Audit</h3>' : '<p class="hint">Live rivals discovered from current search roundups and Reddit/YouTube discussions during Deep Audit:</p>') +
                '<ul>' + extra.map(dc => '<li><b>' + e(dc.name) + '</b>' + (dc.reasonHtml ? ' — ' + dc.reasonHtml : '') + '</li>').join('') + '</ul>' : '';
            })()
          : (!c.competitors.length ? '<p class="hint">Initial local scan stays rules-based and did not verify category rivals yet. Click <b>Deep Audit</b> above to discover live competitors from search roundups and Reddit/YouTube discussions.</p>' : '')) +
        ((b.sections?.[1]?.items || []).find(i => i.title === 'Unverified rivals (bot-protected sites)')
          ? '<p class="hint"><b>' + e('Unverified rivals (bot-protected sites)') + ':</b> ' + e(b.sections[1].items.find(i => i.title === 'Unverified rivals (bot-protected sites)').text) + '</p>' : '') +
        (!b.competitorMap && !deepReport?.competitors?.length && b.sections[1].items.some(i=>i.sources.length) ? '<p>Evidence &amp; sources contains the original competitive notes. Their category and channel scope still need review.</p>' : ''), 'competitor-panel') +
      hypothesisMarkup(c.profile,c) +
      panel('Demo prompt pack','<div class="row-head"><p>' +
        (deepReport?.prompts?.length ? 'Showing 1 prompt per category from your Deep Audit (expand below for the full pack).' : 'Showing 1 sample prompt per category (expand below for all).') + '</p>' +
        (activePrompts.length ? '<button class="copy" data-copy="' + e(activePrompts.map((p,i)=>(i+1)+'. ['+p.stage+'] '+p.text).join('\n')) + '" type="button">Copy all ' + activePrompts.length + ' prompts</button>' : '') +
        '</div>' + promptMixChart(activePrompts) + compactPromptList(b,promptChannel,products), 'prompt-panel') +
      panel('Demonstration and discovery',demoMarkup(b,c,products) + deepBridgeHtml + '<h3>Confirm before proposing</h3><ul>' +
        c.unknowns.map(u=>'<li>'+e(u)+'</li>').join('')+'</ul>', 'demo-panel panel-wide') +
      (c.warnings.length ? panel('Coverage limits','<ul>'+c.warnings.map(w=>'<li>'+e(w)+'</li>').join('')+'</ul>', 'panel-wide') : '') + '</div>';
  }
  if (!r.visible.length && deepReport) {
    if (deepReport.competitors?.length) {
      out += panel('Competitive context (Deep Audit)',
        '<p class="hint">Live rivals discovered from current search roundups and community threads during Deep Audit:</p><ul>' +
        deepReport.competitors.map(dc => '<li><b>' + e(dc.name) + '</b>' + (dc.reasonHtml ? ' — ' + dc.reasonHtml : '') + '</li>').join('') + '</ul>', 'competitor-panel');
    }
    if (deepReport.prompts?.length) {
      const spaPrompts = deepReport.prompts.map(dp => ({
        channel: 'Discovery', stage: dp.stage, text: dp.text, branded: dp.branded,
        buyer: 'prospective buyers', offering: b.company, geography: '',
        rationale: dp.branded ? 'Accuracy check only — keep out of discovery score.' : 'Deep Audit call-ready buyer prompt (unbranded).',
        priority: dp.branded ? 'Branded fact-check' : 'Deep Audit prompt', sources: []
      }));
      out += panel('Demo prompt pack',
        '<div class="row-head"><p>Showing 1 prompt per category from your Deep Audit (expand below for the full pack).</p>' +
        '<button class="copy" data-copy="' + e(spaPrompts.map((p,i)=>(i+1)+'. ['+p.stage+'] '+p.text).join('\n')) + '" type="button">Copy all ' + spaPrompts.length + ' prompts</button></div>' +
        promptMixChart(spaPrompts) + compactPromptList(b, { prompts: spaPrompts }, products), 'prompt-panel');
    }
  }
  if (deepReport?.technicalMarkdown) {
    out += '<section id="deep-teardown" class="panel deep-teardown"><div class="row-head"><div><h2>Technical Deep Audit Tear-Down</h2><p class="hint">Non-overlapping technical scorecard, crawler proof, clone-domain findings &amp; off-site authority gaps · Completed ' + e(new Date(da.updatedAt).toLocaleString()) + '</p></div><button type="button" class="copy" data-copy-deep>Copy full Deep Audit Markdown</button></div><div class="deep-body">' + markdownToHtml(deepReport.technicalMarkdown) + '</div></section>';
  } else if (!da) {
    out += '<section id="deep-teardown" class="panel deep-upsell"><div class="row-head"><div><h2>Want deeper technical &amp; off-site proof?</h2><p class="hint">This report currently uses your fast local brief. Click <b>Deep Audit</b> above to run live per-path crawler checks, clone-domain checks, and off-site roundup gap analysis — overlapping sections will upgrade automatically here.</p></div></div></section>';
  }
  out += '<details class="panel appendix-panel"><summary>Website Signals (' + r.checks.length + ' checked)</summary><div class="appendix-body">' + checksMarkup(r.checks) + '<p>Per-bot robots.txt rules (OAI-SearchBot, PerplexityBot, ClaudeBot), crawlability/noindex headers, plain-HTML pricing, sitemaps, and JSON-LD affect how AI engines discover and cite ' + e(b.company) + '’s pages.</p><button type="button" class="market-control" data-site-check>Recheck website only</button></div></details>';
  const facts = b.productFacts || products;
  return out + '<details class="panel appendix-panel"><summary>Sources and limitations (' + b.sources.length + ' sources)</summary><div class="appendix-body">' +
    b.sources.map(s => '<p>' + sourceLink(s.url,s.title) + ' · ' + e(sourceDetails(s)) + '</p>').join('') +
    '<h3>Cached product documentation</h3>' + facts.map(f => '<p>' + sourceLink(f.url,f.title) +
      ' · Verified ' + e(f.verified) + ' · ' + (f.reviewBy < new Date().toISOString().slice(0,10) ? 'Review due' : e(f.scope)) + '</p>').join('') +
    '<p>Proposed buyer prompts and commercial hypotheses should be validated with the prospect during discovery.</p></div></details>';
}

export function parseDeepAudit(md) {
  if (!md || typeof md !== 'string') return null;
  const sectionBody = re => {
    const m = md.match(new RegExp(`(?:^|\\n)##\\s+(?:\\d+\\.\\s*)?(?:${re})[^\\n]*\\n([\\s\\S]*?)(?=\\n##\\s|$)`, 'i'));
    return m?.[1] ? m[1].trim() : '';
  };
  const inlineMd = s => escape(s)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label, url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  const clipMd = (s, max = 240) => {
    const tokens = s.replace(/\s+/g, ' ').trim().split(/(\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g);
    let out = '', visible = 0;
    for (const tok of tokens) {
      const link = tok.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if (link) {
        if (visible + link[1].length > max) break;
        out += tok; visible += link[1].length;
      } else {
        const rem = max - visible;
        if (rem <= 0) break;
        if (tok.length <= rem) { out += tok; visible += tok.length; }
        else { out += tok.slice(0, rem).replace(/\s+\S*$/, '') + '…'; visible = max; break; }
      }
    }
    return out.trim();
  };
  const verdictRaw = sectionBody('Executive Verdict').split(/\n\s*\n/).find(p => p.trim() && !/^---/.test(p.trim())) || '';
  const verdictClean = verdictRaw.replace(/\s+/g, ' ').trim();
  const clippedVerdict = clipMd(verdictClean, 250);
  const lastPeriod = clippedVerdict.lastIndexOf('. ');
  const verdictClip = verdictClean.length <= 260 ? verdictClean : (lastPeriod >= 100 ? clippedVerdict.slice(0, lastPeriod + 1) : clippedVerdict);
  const tracksBody = sectionBody('Top \\d+ Ranked Pre-Call Talk Tracks|Ranked Pre-Call Talk Tracks');
  const hooks = [];
  for (const m of tracksBody.matchAll(/^\s*\d+\.\s+\*\*([^*]+)\*\*(.*)$/gm)) {
    const title = m[1].replace(/[:\s—–-]+$/, '').trim();
    const rest = (m[2] || '').replace(/^[:\s—–-]+/, '').trim();
    hooks.push({ title, rest: rest ? clipMd(rest, 135) : '' });
    if (hooks.length >= 3) break;
  }
  const aeQuestions = [...tracksBody.matchAll(/\*\*AE question:\*\*\s*[*_"'“”]*([^*\n"“”]{12,}?)[*_"'“”]*$/gim)]
    .map(m => m[1].trim())
    .filter(q => q.length >= 15)
    .slice(0, 5);
  const promptBody = sectionBody('Demo Prompt Pack|Buyer-Words vs\\. Category-Words Demo Prompt Pack');
  const buckets = { problem: [], comparison: [], branded: [] };
  let curStage = 'Buyer problem', curBranded = false, curKey = 'problem';
  for (const raw of promptBody.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('>')) continue;
    if (/^###\s+Compact/i.test(line)) break;
    if (/^###|^\*\*(?:\d+\s+)?(?:Buyer|Late-Stage|Branded|Bucket)/i.test(line)) {
      if (/\bbranded\b|accuracy/i.test(line)) { curStage = 'Branded accuracy'; curBranded = true; curKey = 'branded'; }
      else if (/comparison|late-stage|alternative/i.test(line)) { curStage = 'Late-stage comparison'; curBranded = false; curKey = 'comparison'; }
      else if (/problem|buyer-words/i.test(line)) { curStage = 'Buyer problem'; curBranded = false; curKey = 'problem'; }
      continue;
    }
    const pm = line.match(/^(?:[-*]|\d+\.)\s*(?:[*_"'“”]+)?([^*\n"“”]{18,}?)(?:[*_"'“”]+)?$/);
    if (pm) {
      const text = pm[1].trim();
      if (/^(?:Scoring rule|Bucket \d)/i.test(text)) continue;
      const all = [...buckets.problem, ...buckets.comparison, ...buckets.branded];
      if (!all.some(p => p.text.toLowerCase() === text.toLowerCase())) {
        buckets[curKey].push({ stage: curStage, text, branded: curBranded });
      }
    }
  }
  const prompts = [...buckets.problem.slice(0, 3), ...buckets.comparison.slice(0, 3), ...buckets.branded.slice(0, 2)];
  const compBody = sectionBody('Competitors Observed|Observed Competitors|Live Competitors|Competitive Context');
  const competitors = [];
  for (const m of compBody.matchAll(/^\s*(?:[-*]|\d+\.)\s+\*\*([^*]{2,80})\*\*(.*)$/gm)) {
    const name = m[1].replace(/[:\s—–-]+$/, '').trim();
    const rest = (m[2] || '').replace(/^[:\s—–-]+/, '').trim();
    if (name && !competitors.some(c => c.name.toLowerCase() === name.toLowerCase())) {
      competitors.push({ name, reasonHtml: rest ? inlineMd(clipMd(rest, 180)) : '', rawReason: rest });
    }
    if (competitors.length >= 5) break;
  }
  const bridgeBody = sectionBody('How ChatFeatured Closes the Loop');
  const bridge = [...bridgeBody.matchAll(/^\s*[-*]\s+(.+)$/gm)]
    .map(m => inlineMd(clipMd(m[1].trim(), 220)))
    .slice(0, 5);
  const overlapHeadings = /^##\s+(?:\d+\.\s*)?(?:Executive Verdict|Competitors Observed|Observed Competitors|Live Competitors|Competitive Context|Top \d+ Ranked Pre-Call Talk Tracks|Ranked Pre-Call Talk Tracks|Demo Prompt Pack|Buyer-Words vs\. Category-Words Demo Prompt Pack|How ChatFeatured Closes the Loop)/i;
  const technicalSections = md
    .split(/(?=(?:^|\n)##\s+)/)
    .map(s => s.trim())
    .filter(s => s.startsWith('##') && !overlapHeadings.test(s.split('\n')[0]));
  const technicalMarkdown = technicalSections.join('\n\n');
  if (!verdictClip && !hooks.length && !technicalMarkdown) return null;
  return {
    verdict: verdictClip ? inlineMd(verdictClip) : '',
    hooks: hooks.map(h => '<b>' + escape(h.title) + '</b>' + (h.rest ? ' — ' + inlineMd(h.rest) : '')),
    aeQuestions,
    competitors,
    prompts,
    bridge,
    technicalMarkdown
  };
}

export function summaryMarkup(b) {
  const section=n=>b.sections?.[n]?.items||[];
  const clip=(s,n=230)=>s.length>n?s.slice(0,n).replace(/\s+\S*$/,'')+'…':s;
  const refs=ids=>(ids||[]).map(id=>b.sources.find(s=>s.id===id)).filter(Boolean).slice(0,2).map(s=>sourceLink(s.url,'Source')).join(' · ');
  const claim=i=>i?'<p>'+escape(clip(i.text))+'</p><small>'+escape({verified:'Source cited',hypothesis:'Hypothesis',missing:'Unknown',provided:'Provided'}[i.status]||'Review')+' · '+refs(i.sources)+'</small>':'<p class="hint">Not established in this brief.</p>';
  if(b.identity && b.identity.state!=='supported')return '<section class="panel"><h2>Identity review required</h2>'+identityInfo(b)+'</section>';
  const documented=Object.values(b.buyerChannels||{}).flatMap(c=>c.offerings||[]).filter(isTrueCategory);
  const families=[...new Set((b.preparation ? section(0).slice(1).filter(i=>i.status==='verified').map(i=>i.title) : documented).filter(isTrueCategory))].slice(0,6);
  const buyers=Object.entries(b.buyerChannels||{}).filter(([,c])=>c.status==='confirmed').map(([k,c])=>k+': '+c.buyers.join(', '));
  const competitors=(b.competitorMap||[]).slice(0,4);
  const consensus=section(2).find(i=>i.title==='Reddit user consensus');
  const reddit=section(2).filter(i=>i.title.startsWith('Reddit buyer question')).slice(0,2);
  const deep = b.deepAudit?.status === 'complete' ? parseDeepAudit(b.deepAudit.markdown) : null;
  const baseComp = s => s.toLowerCase().replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const deepComps = (deep?.competitors || []).filter(dc => !competitors.some(c => baseComp(c.name) === baseComp(dc.name))).slice(0, 4);
  const checks=b.websiteChecks||[];
  const flag=(kind)=>{const s=checks.find(c=>c.kind===kind)?.status;return s?kind+': '+s:null;};
  const aiBotCheck=checks.find(c=>c.kind==='AI crawlers');
  const aiBotFlag=aiBotCheck?(aiBotCheck.status==='observed'?'AI crawlers: open':aiBotCheck.detail.match(/Blocked in robots\.txt:\s*([^.]+)/i)?'AI crawlers blocked: '+aiBotCheck.detail.match(/Blocked in robots\.txt:\s*([^.]+)/i)[1]:'AI crawlers: check'):null;
  const priceCheck=checks.find(c=>c.kind==='Pricing & crawlability');
  const priceFlag=priceCheck?(priceCheck.status==='observed'?'HTML pricing: visible':priceCheck.status==='inconclusive'?'Crawl trap: check':'HTML pricing: missing'):null;
  const catMatch=consensus?.text.match(/In (\d+) recent non-branded .*? named (\d+) time/i);
  const aeoFlags=[deep?'Deep Audit: verified':null,aiBotFlag||flag('Robots'),flag('Sitemap'),flag('JSON-LD'),priceFlag,catMatch?`Unbranded Reddit: ${catMatch[2]}/${catMatch[1]}`:null].filter(Boolean);
  const missingTech=['JSON-LD','Sitemap'].filter(k=>checks.find(c=>c.kind===k)?.status==='missing');
  const blockedBots=aiBotCheck?.status==='inconclusive'?aiBotCheck.detail.match(/Blocked in robots\.txt:\s*([^.]+)/i)?.[1]:null;
  const primaryOffer=families[0]||'their core offering';
  const rivalNames=[...competitors.map(r=>r.name),...deepComps.map(r=>r.name)].slice(0,2).join(' & ')||'category rivals';
  const blockedRivals=section(1).find(i=>i.title==='Unverified rivals (bot-protected sites)');
  const step2Text=blockedBots
    ?'Unblock '+blockedBots+' in robots.txt'+(missingTech.length?' and fix missing '+missingTech.join(' & '):'')+', then close Reddit and citation gaps with ChatFeatured content (or MCP workflows).'
    :missingTech.length?'Fix missing '+missingTech.join(' & ')+' and turn citation/Reddit gaps into targeted content.'
    :'Strengthen '+primaryOffer+' pages for AI citations and close Reddit/comparison gaps with ChatFeatured content (or MCP workflows).';
  const actionPlan='<ol><li><b>Track (Multi-Engine):</b> Benchmark '+escape(b.company)+' vs. '+escape(rivalNames)+' across ChatGPT, Gemini, Claude & Perplexity on high-intent '+escape(primaryOffer)+' prompts.</li>'+
    '<li><b>Optimize & Publish:</b> '+escape(step2Text)+'</li>'+
    '<li><b>Prove ROI:</b> Log dated, verifiable wins (first page cited, competitor overtaken) for CFO/leadership renewals—not vague visibility scores.</li></ol>'+
    '<p class="hint"><b>Why DIY breaks here (death by a thousand cuts):</b> Manual laptop checks are geo-biased and miss 7 other engines; keeping crawlers, 404s, pricing schema, and Reddit threads clean every week turns into a multi-tool operational tax without ChatFeatured.</p>';
  const deepBlock = deep
    ? '<section class="deep-highlight"><div class="row-head"><h3>Deep Audit · Priority Call Hooks</h3><span class="pill pill-yellow">Verified</span></div>' +
      (deep.verdict ? '<p>' + deep.verdict + '</p>' : '') +
      (deep.hooks.length ? '<ol>' + deep.hooks.map(h => '<li>' + h + '</li>').join('') + '</ol>' : '') +
      '<p><button type="button" data-open-deep>Open technical tear-down in AEO Report →</button></p></section>'
    : '';
  const openersRaw = deep?.aeQuestions?.length
    ? [...new Set(deep.aeQuestions.map(q => broadenOpener(q, b.company, primaryOffer, rivalNames)))].slice(0, 3)
    : [];
  const openersList = openersRaw.length
    ? openersRaw.map(q => '<li>' + escape(q) + '</li>').join('')
    : section(3).slice(0,3).map(i=>'<li>'+escape(clip(i.text,220))+' '+refs(i.sources)+'</li>').join('');
  const compOverlapRaw = [...new Set(competitors.flatMap(r => r.overlaps.flatMap(o => o.offerings)).filter(isTrueCategory))];
  const accessoryRe = /\b(?:accessories|keycaps?|switches|mouse\s?pads?|skates|grip tape|cables?|wrist rests?|cases?|bags?|straps?|mounts?|chargers?|adapters?)\b/i;
  const hasAccessories = [...families, ...documented].some(f => accessoryRe.test(f));
  const overlapTerms = [...compOverlapRaw];
  if (hasAccessories && !overlapTerms.some(t => /accessories/i.test(t))) {
    const isKeyboardFocused = overlapTerms.some(t => /keyboard/i.test(t));
    overlapTerms.push(isKeyboardFocused ? 'Keyboard accessories' : 'Accessories');
  }
  const audiencePhrase = buyers.length
    ? buyers.map(x => x.replace(/^(B2B|B2C):\s*/i, '')).join(' and ')
    : '';
  const activityPhrase = (b.identity?.activity || '').replace(/\.$/, '').trim();
  const overlapDetail = overlapTerms.length
    ? overlapTerms.slice(0, 4).join(', ') + (audiencePhrase ? ` (${audiencePhrase})` : '')
    : activityPhrase || 'Core category offerings (confirm rival overlap on the call)';
  const summaryCharts = summaryImpactGraphs(b, deep);
  const compCardBody = (competitors.length || deepComps.length)
    ? '<p class="comp-overlap"><b>Category overlap:</b> '+escape(overlapDetail)+'</p><ul>'+
        competitors.map(r=>'<li><b>'+escape(r.name)+'</b> · '+escape(r.overlaps.flatMap(o=>o.offerings).join(', '))+' '+refs(r.sources.slice(-1))+'</li>').join('')+
        deepComps.map(r=>'<li><b>'+escape(r.name)+'</b>'+(r.reasonHtml?' — '+r.reasonHtml:'')+'</li>').join('')+
      '</ul><small>Confirm which of these rivals show up alongside '+escape(b.company)+' in AI recommendations.</small>'
    : '<p class="hint">Initial local scan stays rules-based and did not verify category rivals yet. Click <b>Deep Audit</b> above to discover live competitors from search roundups and Reddit/YouTube discussions.</p>';
  return '<div class="summary-sheet"><header><span class="eyebrow">PRE-CALL SUMMARY</span><h2>'+escape(b.company)+'</h2><p class="hint">Saved evidence · '+escape(b.researchedAt?.slice(0,10)||b.createdAt?.slice(0,10)||'Date unknown')+' · Confirm priorities with the prospect</p>'+(aeoFlags.length?'<p class="hint flag-row"><b>AEO readiness:</b> '+aeoFlags.map(f=>'<span class="pill'+(f.startsWith('Deep Audit')?' pill-yellow':f.includes('missing')||f.includes('blocked')?' pill-orange':f.includes('open')||f.includes('observed')||f.includes('visible')?' pill-green':'')+'">'+escape(f)+'</span>').join(' ')+'</p>':'')+'</header>' +
    (deepBlock ? '<div class="panel dark-panel">' + deepBlock + '</div>' : '') +
    summaryCharts +
    '<div class="summary-grid">'+
    '<section class="card-blue"><h3>Account snapshot</h3>'+claim(section(0)[0])+'<p><b>Offerings:</b> '+escape(families.join(' · ')||'Not established')+'</p><p><b>Buyers:</b> '+escape(buyers.join('; ')||'Channel and paying buyer need confirmation')+'</p></section>'+
    '<section class="card-ink"><h3>Competitive context</h3>'+compCardBody+(blockedRivals?'<p class="hint"><small>'+escape(blockedRivals.text)+'</small></p>':'')+'</section>'+
    '<section class="card-yellow"><h3>Three questions to open the call</h3><ol>'+openersList+'</ol></section>'+
    '<section class="card-green"><h3>How ChatFeatured wins here</h3>'+actionPlan+'</section></div><footer>Condensed from this saved brief. Evidence &amp; sources contains the full research and limitations; no new research or AI calls are run for this view.</footer></div>';
}
