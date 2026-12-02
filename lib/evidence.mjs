import {publicUrl} from './public-web.mjs';
import {readIdentityPage} from './identity.mjs';

export function visibleText(html) {
  return html.replace(/<[^>]*>/g,' ').replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp|uuml|ouml|auml|szlig);/gi,(all,key)=>{
    if (key[0]==='#') {
      const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
      return n>0 && n<=0x10ffff?String.fromCodePoint(n):' ';
    }
    return ({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ',uuml:'ü',ouml:'ö',auml:'ä',szlig:'ß'})[key.toLowerCase()] || all;
  }).replace(/\s+/g,' ').trim();
}
const unique = rows => [...new Set(rows.filter(Boolean))];
const ignore = /\b(?:privacy|cookies?|terms|careers|press|events|login|cart|basket|checkout|my account|contact us|read more|learn more|discover more|home|impressum|datenschutz|jobs|wishlist)\b/i;
const generic = /^(?:(?:all|our|view|shop|explore|discover|featured|new|the|unsere|alle)\s+)*(?:products?|services?|solutions?|industries|shop|catalogue|catalog|collection[s]?|categories|about us|about|trade|wholesale|business|retail|commercial|residential|programme?|produkte|unternehmen|sortiment|mehr erfahren|overview|new arrivals|learn more|view all)$/i;
const group = (text,path) => {
  const s=text+' '+path.replace(/[-_/]/g,' ');
  if (/\b(?:trade|dealer|wholesale|commercial|b2b|enterprise|fachhändler|gewerb\w*|procurement)\b/i.test(s)) return 'trade';
  if (/\b(?:retail|residential|home gym|shop online|online shop|store|direct to consumer|privatkunden)\b/i.test(s)) return 'retail';
  if (/\b(?:about|company|unternehmen|our story)\b/i.test(s)) return 'about';
  if (/\/products?\//i.test(path) || /^\/features?\/?$/i.test(path)) return 'product';
  if (/\b(?:products?|services?|solutions?|collections?|categories|industries|equipment|produkte|sortiment|systeme)\b/i.test(s)) return 'catalogue';
  return 'family';
};
const specialty = /\b(?:activewear|outerwear|loungewear|apparel|tights|leggings|sports bras|tops|shirts|sweatshirts|hoodies|jackets|coats|pants|shorts|sneakers|shoes|footwear|equipment|accessories|clothing|(?:shelving|audio|sound|hi-?fi|speaker|storage|lighting|solar|security|crm|erp|pos|payment|design|booking|product development)\s+systems?|headphones|soundbars?|(?:bluetooth|wireless|smart|studio|desktop|hi-?fi|bookshelf|portable)\s+speakers?|amplifiers|benches|shelving|chairs?|tables?|software|consulting|fulfillment|(?:crm|erp|cdp|data|analytics|revenue|finance|spend|procurement|treasury|developer|cloud|ai|agent|automation|security|observability|commerce|fulfillment|logistics|hr|payroll|email|messaging|support|payments?|product development)\s+platform|installation|ai (?:sales|outbound|marketing|support|coding|search) agents?|outreach|automation|analytics|crm|erp (?:software|system|platform)|cdp|ats|hris|deal flow|pipeline|feature flags|session replay|a\/b testing|error tracking|observability|data enrichment|data warehouse|log management|spend management|corporate (?:credit )?cards?|expense management|accounts payable|procurement (?:software|platform|automation|management)|purchasing software|travel management|treasury|bill pay|payroll|email (?:api|delivery|infrastructure)|transactional (?:and marketing )?emails?|marketing emails?|payment processing|issue track(?:ing|er)|project management|product management|product planning|product development|software planning|sprint planning|bug tracking|help desk|customer support|freight forwarding|customs brokerage|supply chain|warehouse management|3pl|audiosysteme|lautsprecher|kopfhörer|zubehör|keyboards?|gaming mice|gaming mouse|mouse\s?pads?|keycaps?|iems?|grip tape|ptfe skates)\b/iu;
const physicalGoodsOnly = /\b(?:speakers?|keyboards?|gaming mice|gaming mouse|mice|mouse\s?pads?|keycaps?|iems?|headphones?|earphones?|soundbars?|amplifiers?|grip tape|ptfe skates|tables?|chairs?|benches|shelving|activewear|outerwear|loungewear|apparel|tights|leggings|sports bras|tops|shirts|sweatshirts|hoodies|jackets|coats|pants|shorts|sneakers|shoes|footwear|clothing)\b/i;
const featureSystem = /(?:mounting|gasket|pcb|switch|cable|wireless|bluetooth|cooling|lighting|locking)\s+system$/i;
const nonCategoryLabel = /\b(?:studio|studios|atelier|foundry|collective|workshop|collab(?:oration)?s?|spare\s+parts|extras?|add[- ]?ons?|replacements?|integrations?|connectors?|plugins?|capabilities|packages?|benefits|highlights|use cases?|insights?|stories|metrics|benchmarks|reports?|updates|announcements|sync)\s*$|\bparts\s*$|^\d+\s*%|[.!?:]$|^(?:startups?|enterprises?|founders?|teams?|agencies|small businesses?|mid-?market|developers?|investors?|customers?|case studies|resources?|templates?|changelog|docs|documentation|security|trust center|status|community|forum|academy|university|podcasts?|webinars?|events?|partners?|marketplace|company|leadership|features?|capabilities|overview|sales|marketing|engineering|finance|operations|revops|product|design|now|plan|build|method|blog|merch|swag|pricing)$|^(?:try|start|get|book|schedule|request|talk|watch|join|sign|log|build|grow|scale|accelerate|unlock|transform|meet|introducing|welcome|free your|craft|supercharge|ready to)\b|\b(?:that|never|always|without|built for|made for|designed for|powered by|ready for)\b|\b(?:and less|and up|or less|or more|under\s*[$€£]\d+|over\s*[$€£]\d+|by (?:size|layout|color|price|brand|model|type))\b/i;
const promotion = /\b(?:sale|bestsellers?|best sellers?|arrivals|trending|edit|as seen|vision board|guide|support|gallery|news|awards|pricing|kontakt|entdecken|discover|visit|our team)\b/iu;
export const cleanCategory = s => allowedLabel(s) && !promotion.test(s) && !featureSystem.test(s) && !nonCategoryLabel.test(s) && !/^(?:add|see|shop|choose|discover|explore|configure|buy|find|more|mehr|view|all|latest|lastest|featured|popular)\b|\((?:inches|cm|mm)\)$/i.test(s);
const priority={trade:12,retail:10,catalogue:5,product:5,family:3,about:4};
const isOffer = s => cleanCategory(s) && specialty.test(s);
const norm = s => s.toLowerCase().replace(/\s+/g,' ').trim();
// Conservative equivalence: preserve model numbers and variant qualifiers.
export function offeringKey(label) {
  return norm(label).normalize('NFKC').replace(/\s*&\s*/g,' and ')
    .replace(/\s*\((?:final stock|pre-?order|sold out|back in stock|new|limited)\)\s*$/i,'')
    .replace(/\s+collection$/i,'')
    .replace(/mouse\s*pads?/g,'mousepad').replace(/\bmice\b/g,'mouse').replace(/\biems\b/g,'iem').replace(/\binboxes\b/g,'inbox')
    .replace(/\b(keyboard|speaker|headphone|switch|keycap|kit|service|table|chair|amplifier|card|flag|agent|email|workflow|account|solution|tool|system|platform|product|invoice|payment|expense|shipment|warehouse|issue|project|roadmap)s\b/g,'$1');
}
export function mentionsLabel(text,label) {
  const words=s=>offeringKey(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ');
  return (' '+words(text)+' ').includes(' '+words(label)+' ');
}
const allowedLabel = s => s.length>=2 && s.length<=72 && s.split(' ').length<=8 && !generic.test(s) && !ignore.test(s) && !/[?!|<>]/.test(s);
const uiBoilerplate = /^(?:alphabetically,\s*[az]-[az]|price,\s*(?:low|high) to (?:high|low)|date,\s*(?:old|new) to (?:new|old)|(?:show )?filters(?:\s+apply.*)?|featured|best selling|most relevant|share on\b|view full details|\.card["'>\s]*)$/i;
const stockSuffix = /\s*\((?:final stock|pre-?order|sold out|back in stock|new|limited)\)\s*$/i;
const nonOfferingPath = /\/(?:policies|legal|privacy|terms|cookies?|refund|return|shipping|warranty|payment|contact|after-sale|support|faq|faqs|download|downloads|firmware|drivers?|resellers?|sales-agents?|where-to-buy|stockists?|affiliate|blogs?|news|press|press-releases?|careers|jobs|creator-application|try|apps?|integrations?|marketplace|partners?|developers?|events?|webinars?|customers?|case-stud(?:y|ies)|resources?|guides?|templates?|changelog|docs|documentation|security|trust|status|community|forum|academy|university|podcasts?|authors?|glossary|compare|vs|alternatives?|demo|demos|book-demo|request-demo|signup|sign-up|register|company|team|leadership|investors?|brand|merch|swag|reports?|now|stories|ebooks?|whitepapers?|benchmarks?|research|releases?|updates?|manifesto|method|principles|editorial|journal|magazine|newsletter|videos?)(?:\/|$|\?)|-(?:partners?|releases?|changelog|docs|blog|events?|webinars?)(?:\/|$|\?)/i;
const nonOfferingLink = /\b(?:need help|contact\s*(?:us|information)|refund|return|shipping|warranty|payment method|where to buy|resellers?|stockists?|after-sale|faqs?|downloads?|firmware|drivers?|black friday|giveaway|prize draw|affiliate|review program|wl testers|blog posts?|changelog|book a demo|talk to sales|sign in|log in|free trial|trust center)\b/i;
export function parsePage(page, id, label='') {
  const info=readIdentityPage(page);
  const html=page.text.replace(/<!--[\s\S]*?-->|<(script|style|noscript|template|svg|form)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ');
  const main=(html.match(/<main\b[^>]*>([\s\S]*?)<\/main\s*>/i)?.[1] || html)
    .replace(/<(nav|footer|header|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ');
  const blocks=[];
  // Pair a heading with its own following content, never a site-wide navigation menu.
  const pieces=main.split(/(<h[1-4]\b[^>]*>[\s\S]*?<\/h[1-4]\s*>)/gi);
  for (let i=1;i<pieces.length && blocks.length<24;i+=2) {
    const title=visibleText(pieces[i]);
    const text=visibleText(pieces[i+1]||'').slice(0,440);
    if (title && text.length>=14 && !ignore.test(title)) blocks.push({title,text});
  }
  const paragraphs=Array.from(main.matchAll(/<(?:p|li)\b[^>]*>([\s\S]*?)<\/(?:p|li)\s*>/gi),m=>visibleText(m[1]))
    .filter(s=>s.length>=18 && !/cookie preferences|privacy policy/i.test(s) && !uiBoilerplate.test(s)).slice(0,20);
  const title=visibleText(info.title).slice(0,280);
  const description=visibleText(info.description);
  const isProductPage=/\/products?\//i.test(new URL(page.url).pathname);
  const purchase= isProductPage ? [...page.text.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/gi)].map(m=>visibleText(m[0].replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' '))).filter(t=>/add to (?:cart|bag|basket)/i.test(t)).map(t=>t.slice(Math.max(0,t.search(/add to (?:cart|bag|basket)/i)-160),t.search(/add to (?:cart|bag|basket)/i)+100)) : [];
  const excerpts=unique([description,title,...purchase,...blocks.map(b=>b.title+' '+b.text),...paragraphs,visibleText(main).slice(0,440)]).filter(s=>s && !uiBoilerplate.test(s)).slice(0,16).map(s=>s.slice(0,500));
  const links=[];
  for (const m of html.matchAll(/<a\b([^>]{0,4096})>([\s\S]*?)<\/a\s*>/gi)) {
    if (links.length>=180) break;
    const href=m[1].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const text=visibleText(m[2]).slice(0,120), raw=href && (href[1]||href[2]||href[3]);
    if (!raw || !text || raw.startsWith('#') || ignore.test(text)) continue;
    try {
      const url=new URL(raw.replace(/&amp;/g,'&'),page.url);url.hash='';
      if (url.origin!==new URL(page.url).origin || /\.(?:pdf|zip|jpe?g|png|mp4)$/i.test(url.pathname)) continue;
      links.push({url:publicUrl(url.href),label:text,kind:group(text,url.pathname)});
    } catch { /* Skip unsupported URLs. */ }
  }
  // Navigation supplies candidates. Confirm each using separate metadata or main content.
  const pageContext = title + ' ' + description;
  const audioContext = /\b(?:audio|hi-?fi|headphone|earphone|subwoofer|amplifier|acoustic|lautsprecher|soundbar)\b/i.test(pageContext);
  const saasContext = /\b(?:crm|saas|erp|cdp|api|sdk|product analytics|feature flags|session replay|workflow automation|revenue teams?|fintech|spend management|expense management|corporate (?:credit )?cards?|accounts payable|observability|developer platform|cloud platform|help desk|issue tracking|email api|transactional.{0,20}emails?|planning and building products)\b/i.test(pageContext) && !/\b(?:keyboard|gaming mouse|mice|activewear|furniture|cast iron|cookware|strength equipment|audio|hi-?fi)\b/i.test(pageContext);
  const namedFamilies=excerpts.flatMap(t=>[...t.matchAll(/\b(?:gaming mice|gaming mouse|keyboards?|mouse\s?pads?|keycaps?|IEMs?|headphones?|earphones?|soundbars?|(?:bluetooth|wireless|smart|studio|desktop|hi-?fi|bookshelf|portable)\s+speakers?|grip tape|PTFE skates|AI (?:sales|outbound|marketing|support|coding|search) agents?|sales outreach|outbound automation|workflow automation|lead generation|marketing automation|CRM platform|CRM software|ERP software|ERP platform|ERP system|CDP platform|ATS software|HRIS platform|revenue platform|sales pipeline|deal flow|product analytics|web analytics|feature flags|session replay|A\/B testing|error tracking|observability|data enrichment|data warehouse|log management|sales engagement|sales intelligence|revenue intelligence|conversation intelligence|spend management|corporate (?:credit )?cards?|expense management|accounts payable|procurement (?:software|platform|automation|management)|purchasing software|travel management|treasury management|bill pay|payroll software|accounting software|email API|email delivery|transactional (?:and marketing )?emails?|marketing emails?|payment processing|issue track(?:ing|er)|project management|product management|product planning|product development(?: system| platform)?|software planning|sprint planning|bug tracking|help desk|customer support|freight forwarding|customs brokerage|supply chain management|warehouse management|3PL fulfillment|ecommerce (?:order )?fulfillment|order fulfillment|B2B fulfillment|SaaS platform)\b/gi)].map(m=>m[0]));
  for (const acronym of ['CRM','ERP','CDP','ATS','HRIS']) {
    if (new RegExp('\\b' + acronym + '\\b', 'i').test(pageContext)) {
      namedFamilies.push(...excerpts.flatMap(t=>[...t.matchAll(new RegExp('\\b' + acronym + '\\b', 'gi'))].map(m=>m[0])));
    }
  }
  if (audioContext) namedFamilies.push(...excerpts.flatMap(t=>[...t.matchAll(/\bspeakers?\b/gi)].map(m=>m[0])));
  const rawProductTitle=isProductPage?title.split(/\s+(?:[|—–]|&ndash;)\s+/)[0].trim():'';
  const cleanedProductTitle=rawProductTitle.replace(stockSuffix,'').trim();
  const productTitle=cleanedProductTitle && excerpts.some(s=>mentionsLabel(s,cleanedProductTitle))?cleanedProductTitle:rawProductTitle;
  const skuLabel=s=>/\b(?:[a-z]{1,4}\d{2,4}|\d{2,4}[a-z]{1,3}|mk\d+|v\d+)\b| - |\bfor\s+[A-Z]|\(/i.test(s) || s.split(/\s+/).length>=5;
  const isCollectionPage=/\/(?:collections?|categor(?:y|ies)|shop|catalog(?:ue)?)\//i.test(new URL(page.url).pathname);
  const rawCollectionTitle=isCollectionPage?title.split(/\s*(?:[|—–]|&ndash;| - )\s*/)[0].trim():'';
  const collectionTitle=rawCollectionTitle && cleanCategory(rawCollectionTitle) && !skuLabel(rawCollectionTitle) && excerpts.some(s=>mentionsLabel(s,rawCollectionTitle))?rawCollectionTitle:'';
  const categoryLinks=links.filter(l=>{const p=new URL(l.url).pathname;return !/\/products?\//i.test(p) && !nonOfferingPath.test(p) && !skuLabel(l.label);}).map(l=>l.label);
  const formatLabel = s => (s === s.toUpperCase() && s.length > 4 && /[A-Z]{4,}/.test(s)) ? s.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : s;
  const catalogueLinkLabels=new Set(links.filter(l=>/\/(?:collections?|categor(?:y|ies)|shop|catalog(?:ue)?|solutions?|services?)\//i.test(new URL(l.url).pathname) && !nonOfferingPath.test(new URL(l.url).pathname) && !skuLabel(l.label)).map(l=>formatLabel(l.label)));
  const rawCandidates=unique([collectionTitle,...namedFamilies,label,...(isProductPage?[]:blocks.map(b=>b.title).filter(t=>!skuLabel(t))),...categoryLinks].map(formatLabel));
  // Prefer capitalized forms over lowercase duplicates when consolidating later.
  const candidates=[...rawCandidates].sort((a,b)=>Number(/[A-Z]/.test(b[0]||''))-Number(/[A-Z]/.test(a[0]||'')));
  const families=candidates.filter(name=>{
    if(!cleanCategory(name) || skuLabel(name))return false;
    if(saasContext && physicalGoodsOnly.test(name))return false;
    const word=norm(name), block=blocks.find(b=>norm(b.title)===word);
    if(!excerpts.some(s=>mentionsLabel(s,name)))return false;
    if(name===collectionTitle || catalogueLinkLabels.has(name) || namedFamilies.includes(name) || (!isProductPage && isOffer(name)) || (isProductPage && categoryLinks.includes(name) && isOffer(name)))return true;
    // Unfamiliar industry terms can qualify when the business describes supplying them.
    return block && norm(block.text).includes(word) &&
      /\b(?:we (?:manufacture|supply|provide|design|sell)|our (?:service|product)|for (?:retailers|households)|add to cart)\b/i.test(block.text);
  }).slice(0,16);
  // Fall back to the product page title only when no broad category was found on the page.
  if(!families.length && productTitle && cleanCategory(productTitle) && excerpts.some(s=>mentionsLabel(s,productTitle))) families.push(productTitle);
  return {id,title:visibleText(info.title).slice(0,280)||label||page.url,url:page.url,accessed:new Date().toISOString().slice(0,10),excerpts,families,links};
}

export async function collectEvidence({page,allowed,read,signal,onProgress=()=>{}}) {
  const origin=new URL(page.url).origin, pages=[], pending=new Map(), seen=new Set([page.url]), groups=new Map(), gaps=[];
  function add(response,label) {
    const entry=parsePage(response,'web'+(pages.length+1),label);
    for(const link of entry.links) if (!seen.has(link.url) && !pending.has(link.url) && allowed(new URL(link.url).pathname)) pending.set(link.url,link);
    delete entry.links;pages.push(entry);
  }
  add(page,'');
  for(let attempt=0;attempt<5 && pending.size;attempt++){
    signal?.throwIfAborted();
    const region=new URL(page.url).pathname.split('/')[1];
    const crossRegion=l=>/^[a-z]{2}$/i.test(region) && /^\/[a-z]{2}(?:\/|$)/.test(new URL(l.url).pathname) && new URL(l.url).pathname.split('/')[1]!==region;
    const score=l=>(crossRegion(l)?-20:0)+priority[l.kind]+(isOffer(l.label)||(cleanCategory(l.label)&&specialty.test(new URL(l.url).pathname.replace(/[-_/]/g,' ')))?7:0)-(promotion.test(l.label)?12:0)-(l.kind==='about'&&(groups.get('about')||0)>=1?20:0)-2*(groups.get(l.kind)||0);
    const usable=[...pending.values()].filter(l=>{const p=new URL(l.url).pathname;return !/^\/(?:search|account|cart|checkout|login|register)(?:\/|$)/i.test(p) && !nonOfferingPath.test(p) && !nonOfferingLink.test(l.label);});
    if(!usable.length)break;
    const topics=l=>new Set((l.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>2&&!/^(products?|collections?|pages|shop|all|the|and|with|for|our|www|com)$/.test(w)));
    const relevance=l=>{
      const words=topics(new URL(l.url).pathname+' '+l.label);
      const similarity=Math.max(0,...pages.slice(1).map(p=>{const other=topics(new URL(p.url).pathname+' '+p.title);return [...words].filter(w=>other.has(w)).length/Math.max(1,words.size);}));
      const support=/firmware|downloads?|drivers?|support|manuals?|faqs?/i.test(l.label)?18:0;
      return score(l)-support-12*similarity+(/\/products?\//.test(l.url)&&!pages.some(p=>/\/products?\//.test(p.url))?10:0);
    };
    const next=usable.sort((a,b)=>relevance(b)-relevance(a))[0];
    pending.delete(next.url);seen.add(next.url);groups.set(next.kind,(groups.get(next.kind)||0)+1);
    try {
      onProgress('Reading '+next.label.slice(0,80));
      const child=await read(next.url,u=>u.origin===origin && allowed(u.pathname));
      if (child.candidate || child.status!==200 || new URL(child.url).origin!==origin || !/html/i.test(child.headers['content-type']||'')) {gaps.push(next.label+' was unavailable.');continue;}
      if (pages.some(p=>p.url===child.url)) continue;
      if (/verify you are human|checking your browser|domain is for sale/i.test(visibleText(child.text.slice(0,9000)))) {gaps.push(next.label+' could not be verified.');continue;}
      seen.add(child.url);pending.delete(child.url);add(child,next.label);
    } catch(e) {signal?.throwIfAborted();gaps.push(next.label+' could not be read: '+e.message);}
  }
  return {pages,gaps};
}

