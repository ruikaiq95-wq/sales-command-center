import {collectEvidence,parsePage} from './evidence.mjs';
import {publicReader, publicUrl, hostOf} from './public-web.mjs';

const clean = value => String(value || '').replace(/<[^>]+>/g,' ').replace(/&amp;/gi,'&').replace(/&(?:#x27|#39|apos);/gi,"'").replace(/&(?:nbsp|quot);/gi,' ').replace(/\s+/g,' ').trim();
function attrs(tag) {
  const out = Object.create(null);
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4];
  return out;
}
const categories = {
  peripherals:/\b(?:gaming mice|gaming mouse|keyboards?|mousepads?|IEMs?)\b/i,
  audio:/\b(?:headphones?|loudspeakers?|amplifiers?|audio systems?|high[- ]end audio|kopfhörer|lautsprecher|verstärker|audiosysteme|audiogeräte)\b/iu,
  apparel:/\b(?:apparel|clothing|activewear|sportswear|yoga wear|yoga pants|leggings|loungewear)\b/i,
  logistics:/\b(?:logistics|3pl|fulfill?ment|freight|warehous\w*|shipping services)\b/i,
  domains:/\b(?:premium domains?|domain (?:names?|marketplaces?|brokerage|auctions?)|aftermarket domains?)\b/i,
  software:/\b(?:software|CRM|SaaS|customer platform|AI (?:agent|sales|search|platform|tool|assistant)|outreach|automation|analytics|workflow)\b/i,
  finance:/\b(?:banking|business bank accounts|treasury management|investment advice|spend management|expense management|corporate (?:credit )?cards?|accounts payable|fintech|payroll|bill pay)\b/i,
  marine:/\b(?:marine propulsion|outboard motors?|boat engines?)\b/i,
  cookware:/\b(?:skillets?|cookware|bakeware)\b/i,
  equipment:/\b(?:fitness equipment|strength equipment|training benches|exercise benches)\b/i
};
function words(s) {
  return clean(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}](?:[+&][\p{L}\p{N}])+|[\p{L}\p{N}]{2,}/gu) || [];
}
const common = new Set('the and with from your our company provides offers sells about home solutions services products buyers customers official business online platform shop group store welcome that their this inc llc ltd for of to in is an at we by our through are across leading more all'.split(' '));
function relevantWords(s) { return words(s).filter(w => !common.has(w)); }
export function compatible(activity, text) {
  const a = Object.keys(categories).filter(k => categories[k].test(activity));
  const b = Object.keys(categories).filter(k => categories[k].test(text));
  if (a.length && b.length) return a.some(k => b.includes(k));
  return relevantWords(activity).some(w => relevantWords(text).includes(w));
}
export function readIdentityPage(page) {
  const html = page.text;
  const tags = [...html.matchAll(/<(?:meta|link)\b[^>]{0,2048}>/gi)].map(m => attrs(m[0]));
  const meta = key => clean(tags.find(t => (t.name || t.property)?.toLowerCase() === key)?.content);
  const title = clean(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]) || meta('og:title') || meta('twitter:title');
  const description = meta('description') || meta('og:description') || meta('twitter:description');
  const body = clean(html.replace(/<(script|style|noscript|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<head\b[^>]*>[\s\S]*?<\/head>/i,' ')).slice(0,2500);
  const paragraphs = Array.from(html.replace(/<(script|style|noscript|nav|header|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').matchAll(/<p\b[^>]*>([\s\S]*?)<\/p\s*>/gi), m => clean(m[1])).filter(s => s.length >= 22);
  const orgs = [];
  let structured = false, hasOfferSchema = false;
  for (const m of html.matchAll(/<script\b([^>]{0,2048})>([\s\S]*?)<\/script>/gi)) {
    if (attrs(m[1]).type?.toLowerCase() !== 'application/ld+json') continue;
    try {
      const json = JSON.parse(m[2]); structured = true;
      for (const entry of [json].flat().flatMap(x => x?.['@graph'] || x || [])) {
        const types = [entry?.['@type']].flat().filter(Boolean);
        if (types.some(t => ['Organization','Corporation','LocalBusiness','OnlineStore'].includes(t)) && typeof entry.name === 'string') orgs.push(entry.name);
        if (types.some(t => ['Product','Offer','AggregateOffer','SoftwareApplication','PriceSpecification'].includes(t)) || entry?.offers) hasOfferSchema = true;
      }
    } catch { /* Invalid blocks cannot establish organization identity. */ }
  }
  const metaRobots = tags.filter(t => ['robots','googlebot','gptbot','oai-searchbot'].includes(t.name?.toLowerCase())).map(t => t.content || '').join(' ');
  const metaNoindex = /\b(?:noindex|none)\b/i.test(metaRobots);
  const canonical = tags.find(t => t.rel?.toLowerCase().split(/\s+/).includes('canonical'))?.href;
  let canonicalUrl = null;
  if (canonical) try { canonicalUrl = publicUrl(new URL(canonical,page.url).href); } catch { /* Unusable publisher claim. */ }
  const rawName = (orgs[0] || meta('og:site_name') || title.split(/\s+[|–—-]\s+/).find(v => v.toLowerCase().includes(hostOf(page.url).split('.')[0])) || title.split(/\s+[|–—-]\s+/)[0] || '').slice(0,150);
  const name = rawName.replace(/\s+official\s+(?:website|site|store)\s*$/i, '').trim() || rawName;
  return {name,title,description,body,paragraphs,canonicalUrl,structured,hasOfferSchema,metaNoindex};
}
const aiBots = ['OAI-SearchBot', 'GPTBot', 'PerplexityBot', 'ClaudeBot', 'Google-Extended'];
export function aiCrawlerAccess(robotsText, path = '/') {
  const allowed = [], blocked = [];
  for (const bot of aiBots) {
    if (robotsAllows(robotsText || '', path, bot.toLowerCase())) allowed.push(bot);
    else blocked.push(bot);
  }
  return {allowed, blocked};
}
// Match the most specific user-agent group, then the longest matching path rule.
export function robotsAllows(text, path, agent = 'salescommandcenter') {
  const groups=[]; let group, started=false;
  for (const line of text.split(/\r?\n/)) {
    const m=line.replace(/#.*/,'').match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const key=m[1].toLowerCase(), v=m[2];
    if (key === 'user-agent') {
      if (!group || started) {group={agents:[],rules:[]}; groups.push(group); started=false;}
      group.agents.push(v.toLowerCase());
    } else if (group && ['allow','disallow'].includes(key)) {
      started=true;
      if (v && v.length <= 512) group.rules.push({allow:key==='allow',v});
    }
  }
  const score = g => Math.max(-1,...g.agents.map(a => a==='*'?0:agent.includes(a)?a.length:-1));
  const best = Math.max(-1,...groups.map(score));
  if (best<0) return true;
  const matches=groups.filter(g=>score(g)===best).flatMap(g=>g.rules).filter(({v})=>{
    // Ordered literal pieces avoid an unbounded wildcard regular expression.
    const exact=v.endsWith('$'), pattern=exact?v.slice(0,-1):v;
    const parts=pattern.split('*'); let pos=0;
    for (const [i,p] of parts.entries()) {
      if (!p) continue;
      const found=path.indexOf(p,pos);
      if (found<0 || (i===0 && found!==0)) return false;
      pos=found+p.length;
    }
    return !exact || pattern.endsWith('*') || (parts.length===1 ? path===pattern : path.endsWith(parts.at(-1)));
  }).sort((a,b)=>b.v.replace(/[*$]/g,'').length-a.v.replace(/[*$]/g,'').length || Number(b.allow)-Number(a.allow));
  return matches[0]?.allow ?? true;
}
export async function inspectSite(input,{signal,read:suppliedRead}={}) {
  const newReader=()=>suppliedRead || publicReader({signal,maxBytes:4000000});
  const read=newReader();
  const submitted=publicUrl(input), origin=new URL(submitted).origin, date=new Date().toISOString();
  const checks=[];
  const identity={submitted, resolved:null, canonical:null, approved:null, name:'', activity:'', state:'unavailable', reason:'The site could not establish its identity.', checkedAt:date, evidence:[], candidates:[]};
  function record(kind,url,status,detail,httpStatus=null) {checks.push({kind,url,status,detail:detail.slice(0,650),httpStatus,checkedAt:date});}
  async function resource(url,kind,allowRedirect) {
    try {return await read(url,allowRedirect);} catch (e) {record(kind,url,'unavailable',e.message);return null;}
  }
  const robotsUrl=origin+'/robots.txt', robots=await resource(robotsUrl,'Robots',next=>next.pathname==='/robots.txt');
  if(robots?.candidate){identity.state='conflicting';identity.reason='Site access rules redirect to a different domain. Check the official website.';identity.candidates=[new URL(robots.candidate).origin+'/'];return {identity,checks};}
  const rawRobots = robots?.text || '';
  const robotsText = rawRobots.replace(/<(?:!doctype|html)\b[\s\S]*$/i, '');
  const htmlOnlyRobots = /<(?:!doctype|html)\b/i.test(rawRobots) && !/(?:^|\n)\s*user-agent\s*:/i.test(robotsText);
  const unknownRobots=!robots || robots.candidate || (robots.status!==404 && robots.status!==410 && (robots.status<200 || robots.status>=300)) || htmlOnlyRobots;
  if (robots) record('Robots',robotsUrl,unknownRobots?'inconclusive':robots.status===200?'observed':'missing',unknownRobots?'Unable to determine site access rules.':robots.status===200?'Read access rules for SalesCommandCenter.':'No file at this location.',robots.status);
  if (robots && robots.status === 200 && !unknownRobots) {
    const bots = aiCrawlerAccess(robotsText, new URL(submitted).pathname);
    record('AI crawlers', robotsUrl, bots.blocked.length ? 'inconclusive' : 'observed',
      bots.blocked.length
        ? `Blocked in robots.txt: ${bots.blocked.join(', ')}. Allowed: ${bots.allowed.join(', ') || 'none'}.`
        : `All checked AI crawlers allowed on this path (${bots.allowed.join(', ')}).`, robots.status);
  }
  const allowed = path => !unknownRobots && robotsAllows(robotsText,path);
  if (!allowed(new URL(submitted).pathname)) {identity.reason=unknownRobots?'The site access rules could not be read. Supply another accessible official URL.':'The site access rules disallow this page. Supply another permitted official URL.';record('Homepage',submitted,'not checked',identity.reason); return {identity,checks};}
  const page=await resource(submitted,'Homepage',next=>allowed(next.pathname));
  if (!page) { identity.reason='The website could not be read. This is an access/check failure, not evidence that the business has no identity. See website checks for details.'; return {identity,checks}; }
  identity.resolved=page.url;
  if (page.candidate) {
    identity.state='conflicting'; identity.reason='The submitted site redirects to a different origin. Verify the proposed business separately.';
    identity.candidates.push(page.candidate); record('Redirect',submitted,'inconclusive',identity.reason,page.status); return {identity,checks};
  }
  record('Homepage',page.url,page.status===200?'observed':'unavailable','HTTP '+page.status+' · '+page.chain.join(' → '),page.status);
  if (page.status!==200) {
    identity.reason=[401,403,429].includes(page.status)
      ? `The website refused the app’s automated identity check (HTTP ${page.status}). Company identity is unverified, not disproven. This check runs before brief preparation. Use another accessible official company page; do not bypass the site’s access controls.`
      : `The website returned HTTP ${page.status}, so the app could not check its identity. See website checks for details.`;
    return {identity,checks};
  }
  if (!/text\/html|application\/xhtml/i.test(page.headers['content-type']||'')) { identity.reason='The website did not return an HTML page, so its identity could not be checked.'; return {identity,checks}; }
  const p=readIdentityPage(page);
  identity.canonical=p.canonicalUrl;
  identity.name=p.name;
  const suspect=/domain (?:is |may be )?for sale|buy this domain|domain is parked|parked domain|verify you are human|checking your browser|just a moment|sign in to continue/i.test([p.title,p.description,p.body.slice(0,600)].join(' '));
  const validMetaDesc = p.description && p.description.length >= 25 && !suspect && !/\b(?:cookie|javascript|enable js|coming soon|under construction)\b/i.test(p.description) ? p.description : '';
  const activity = validMetaDesc || [...(p.paragraphs || []), ...p.body.split(/(?<=[.!?])\s+/)].find(t => t.length>=22 && (Object.values(categories).some(re=>re.test(t)) || /\b(?:manufactur\w+|designs?|suppl(?:y|ies)|sells?|provides?|makes?|develops?|builds?|helps?|enables?|automat\w+|detects?|tracks?|monitors?|manages?|powers?|wholesale|retail|therapy|consulting|agency|speciali[sz]\w+)\b/i.test(t))) || '';
  identity.activity=activity.slice(0,450);
  const nameTokens=relevantWords(p.name).filter(w=>!['software','logistics','equipment','technology','systems','and','retail','best','website'].includes(w));
  const bodyTokens=words(p.body).join(' ');
  const nameSupported=nameTokens.some(w=>bodyTokens.includes(w) || hostOf(page.url).split('.')[0].includes(w));
  identity.evidence=[{url:page.url,title:p.title.slice(0,300)||'Company page',excerpt:[p.name,identity.activity].filter(Boolean).join(' · ').slice(0,600)}];
  const conflict=p.canonicalUrl && hostOf(p.canonicalUrl)!==hostOf(page.url);
  const spaShell=p.body.length<45 && Boolean(validMetaDesc) && /<script\b/i.test(page.text);
  identity.state=suspect||conflict?'conflicting':p.name && nameSupported && activity && (p.body.length>=45 || spaShell)?'supported':'uncertain';
  identity.reason=suspect?'Page appears parked, for sale or access restricted.':conflict?'The canonical claim names a different domain.':identity.state==='supported'?'Page identity and its description of the offering agree.':'The page does not establish both an organization name and a business activity.';
  if (conflict) identity.candidates.push(p.canonicalUrl);
  if (identity.state!=='supported') return {identity,checks};
  identity.approved=page.url;
  record('Page metadata',page.url,'observed',[p.title,p.description].filter(Boolean).join(' · '));
  record('JSON-LD',page.url,p.structured?'observed':'missing',p.structured?'A parseable JSON-LD block was present. Its contents and eligibility are unverified.':'No parseable JSON-LD block found in the returned HTML.');
  const xRobots = String(page.headers?.['x-robots-tag'] || '');
  const noindex = p.metaNoindex || /\b(?:noindex|none)\b/i.test(xRobots);
  const thinHtml = p.body.length < 120 || /\b(?:enable javascript|javascript is required|you need to enable javascript)\b/i.test(p.body);
  const cfChallenge = Boolean(page.headers?.['cf-mitigated']) || (/cloudflare/i.test(String(page.headers?.server || '')) && /just a moment|checking your browser|attention required/i.test(p.title + ' ' + p.body));
  const plainPrice = /(?:[$€£]\s?\d+(?:,\d{3})*(?:\.\d{2})?|\b(?:per month|\/mo|\/month|free plan|starting at)\b)/i.test(p.body);
  const crawlNotes = [];
  if (noindex) crawlNotes.push('noindex directive detected (AI search crawlers may skip this page)');
  if (cfChallenge) crawlNotes.push('Cloudflare challenge or bot mitigation header detected');
  else if (thinHtml) crawlNotes.push('client-side JS-only shell or very thin raw HTML detected (AI crawlers see no rendered page body)');
  crawlNotes.push(plainPrice ? 'plain-HTML pricing text visible' : 'no plain-HTML pricing text on homepage (check /pricing for JS-only rendering)');
  if (p.hasOfferSchema) crawlNotes.push('Product/Offer JSON-LD present');
  record('Pricing & crawlability', page.url,
    noindex || cfChallenge || thinHtml ? 'inconclusive' : (plainPrice || p.hasOfferSchema) ? 'observed' : 'missing',
    crawlNotes.join('; ') + '.');
  const sitemap=origin+'/sitemap.xml', llmsUrl=origin+'/llms.txt';
  const fetchSitemap = !allowed('/sitemap.xml')
    ? Promise.resolve(record('Sitemap',sitemap,'not checked','Site access rules disallow this resource.'))
    : resource(sitemap,'Sitemap',next=>allowed(next.pathname)).then(s => {
        if (s) record('Sitemap',sitemap,s.status===404?'missing':s.status!==200?'unavailable':/<(?:urlset|sitemapindex)\b/i.test(s.text)?'observed':'inconclusive','Conventional sitemap location only. Check alternate locations with the site owner.',s.status);
      });
  const fetchLlms = (!suppliedRead && allowed('/llms.txt'))
    ? resource(llmsUrl, 'llms.txt', next => allowed(next.pathname)).then(l => {
        if (l) {
          const ok = l.status === 200 && !/<html\b/i.test(l.text) && l.text.trim().length >= 20;
          record('llms.txt', llmsUrl, ok ? 'observed' : l.status === 404 ? 'missing' : 'inconclusive',
            (ok ? 'Readable llms.txt file found.' : 'No readable llms.txt at site root.') + ' Minor AEO signal (~0.2% of citations); not a substitute for structured pages and third-party authority.', l.status);
        }
      })
    : Promise.resolve();
  await Promise.all([fetchSitemap, fetchLlms]);
  return {identity,checks,officialPage:()=>parsePage(page,'candidate'),collect:(onProgress)=>collectEvidence({page,allowed,read:newReader(),signal,onProgress})};
}
export function validateAlignment(brief, identity) {
  if (identity.state!=='supported' || !identity.approved || hostOf(brief.website)!==hostOf(identity.approved)) throw Error('Research did not match the approved company domain.');
  const official=new Set(brief.sources.filter(s=>hostOf(s.url)===hostOf(identity.approved)).map(s=>s.id));
  const facts=brief.sections[0].items.filter(i=>i.status==='verified' && i.sources.some(s=>official.has(s)));
  if (!relevantWords(identity.name).some(w=>words(brief.company).includes(w)) || !facts.some(i=>compatible(identity.activity.split(/\s+/).filter(w=>!words(identity.name).includes(w.toLowerCase())).join(' '),i.text))) throw Error('Cited name or offering conflicts with the checked company identity.');
  const proposed=[...brief.sections[1].items,...brief.sections[2].items,...(brief.promptMap||[])].map(i=>[i.title,i.text,i.offering].filter(Boolean).join(' '));
  for(const c of Object.values(brief.buyerChannels||{}))if(c.status==='confirmed')proposed.push(c.offerings.join(' '));
  for (const r of brief.competitorMap || []) proposed.push([r.name, r.reason, ...r.overlaps.flatMap(o => o.offerings)].join(' '));
  for (const c of Object.values(brief.buyerChannels || {})) if (c.prep) proposed.push(c.prep.moment, c.prep.mechanism);
  const approved=Object.keys(categories).filter(k=>categories[k].test(identity.activity));
  for(const text of proposed){
    const subject=Object.keys(categories).filter(k=>categories[k].test(text));
    if(approved.length && subject.length && !subject.some(k=>approved.includes(k)) && !facts.some(f=>subject.some(k=>categories[k].test(f.text)))){
      throw Error('A proposed offering, competitor or prompt conflicts with the checked business activity.');
    }
  }
  const commercial=proposed.join(' ');
  if (approved.includes('logistics')&&!approved.includes('domains')&&/\b(?:afternic|sedo|namecheap|godaddy)\b|(?:^|\s)Atom(?:$|\s| ·)/i.test(commercial)) throw Error('Proposed competitors or prompts conflict with the logistics identity.');
}
