function buyerPattern(modifiers, nouns) {
  return new RegExp('^(?:(?:' + modifiers.join('|') + ')\\s+){0,3}(?:' + nouns.join('|') + ')\\b', 'i');
}
const businessBuyer = buyerPattern([
  'small', 'large', 'local', 'independent', 'enterprise', 'commercial', 'corporate', 'industrial', 'mid[- ]market',
  'growing', 'other', 'online', 'business', 'mid-sized', 'medium-sized', 'professional', 'global', 'regional',
  'public', 'private', 'consumer(?: goods| products)?', 'retail', 'direct[- ]to[- ]consumer', 'DTC', 'B2B'
], [
  'businesses', 'business(?=[.,!?]|$)', 'companies', 'organizations?', 'enterprises?', 'institutions?', 'employers?',
  'retailers?', 'brands?', 'manufacturers?', 'distributors?', 'merchants?', 'agencies', 'factories', 'restaurants?',
  'hospitals?', 'clinics?', 'schools?', 'universities', 'firms?', 'wholesalers?', 'teams of professionals',
  '(?:business|commercial|corporate|B2B) (?:customers?|clients?)',
  '(?:sales|marketing|finance|procurement|operations|IT|HR|recruiting|customer service|service|business) (?:teams?|departments?)'
]);
const consumerBuyer = buyerPattern([
  'individual', 'private', 'local', 'everyday', 'home', 'online', 'retail', 'end', 'US', 'American'
], [
  'consumers', 'consumer(?=[.,!?]|$)', 'shoppers?', 'households?', 'families', 'homeowners?', 'individuals?', 'parents?', 'individual athletes?',
  '(?:individual|residential|consumer|retail|B2C) customers?', 'private clients?', 'home users?', 'home cooks?'
]);
const buyerRelation = /\b(?:for|to|serves?|serving|targets?|targeting|caters to|customers (?:are|include)|clients (?:are|include)|buyers (?:are|include)|customer base includes|customer groups include|purchased by|bought by)\s+/gi;
const selling = /\b(?:sells?|offers?|provides?|supplies|manufactures?|produces?|designs?|makes?|develops?|markets?|operates?|licenses?|ships?|builds?|distributes?|presents?)\b/i;
const uncertain = /\b(?:may|might|could|plausible|potential(?:ly)?|possibly|unclear|unconfirmed|unknown|appears?|seems?|unlikely|whether|doesn['’]t|does not|do not|not|no evidence|plans? to|hopes? to|aims? to|previously|formerly|no longer)\b/i;
const industries = {
  saas: /\b(?:saas|software as a service|cloud[- ]based software|software subscription)\b/i,
  software: /\b(?:software|saas|CRM)\b/i,
  crm: /\b(?:CRM|customer relationship management)\b/i,
  ecommerce: /\b(?:e-?commerce|online (?:store|shop)|webshop)\b/i,
  retail: /\b(?:retail stores?|retail chain|retails?|retailer|storefront|online (?:store|shop)|direct[- ]to[- ]consumer|DTC)\b/i,
  consumer_products: /\b(?:consumer (?:goods|products)|apparel|footwear|clothing|furniture|cosmetics|skincare|groceries|shoes|bikes|bicycles|toys|cookware|backpacks)\b/i,
  consumer_services: /\b(?:personal training|home (?:cleaning|repair)|consumer services?|residential (?:cleaning|plumbing)|travel bookings?)\b/i,
  travel: /\b(?:travel|hotels?|flights?)\b/i,
  marketing: /\bmarketing\b/i
};

function host(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.hostname.replace(/^www\./, '') : '';
  } catch { return ''; }
}

function buyerSignals(text) {
  const groups = new Set();
  // Only buyer objects immediately following a relationship cue count. The
  // end users of a merchant's customers are not a second paying audience.
  const direct = text.replace(/\bsmall and medium[- ]sized/gi, 'small')
    .split(/\b(?:to|who|that|which|can)\s+(?:re-?sell|sell|reach|serve|target|market|deliver)\b/i)[0]
    .split(/\b(?:enables?|helps?|allows?|lets?|connects?)\b/i)[0];
  const describesOffer = selling.test(direct) || /\b(?:is (?:a|an)|platform for|software for|subscriptions? for|plans? for|designed for|made for|available to)\b/i.test(direct);
  for (const match of direct.matchAll(buyerRelation)) {
    if (/^(?:for|to)\s+$/i.test(match[0]) && !describesOffer) continue;
    const rest = direct.slice(match.index + match[0].length);
    const chunks = rest.split(/\s*(?:,|\band\b|&)\s*/i);
    for (const chunk of chunks) {
      const phrase = chunk.replace(/^(?:(?:both|also|its|their|the|a|an)\s+)*/i, '');
      const group = businessBuyer.test(phrase) ? 'B2B' : consumerBuyer.test(phrase) ? 'B2C' : null;
      if (!group) break;
      groups.add(group);
      const buyer = phrase.match(group === 'B2B' ? businessBuyer : consumerBuyer)[0];
      if (phrase.slice(buyer.length).trim()) break;
    }
  }
  const consumerChannel = /\b(?:sells?|selling) (?:its products? )?direct[- ]to[- ]consumer\b/i.test(direct);
  const consumerModel = /\b(?:direct[- ]to[- ]consumer|DTC (?:brand|retailer)|consumer retail(?:er)?|consumer[- ]facing retailer|B2C (?:brand|retailer|company))\b/i;
  if (consumerChannel || (!groups.size && describesOffer && consumerModel.test(direct))) groups.add('B2C');
  if (!groups.size && describesOffer && /\b(?:enterprise (?:software|saas)|business[- ]to[- ]business|B2B (?:software|supplier|company|platform|services?)|(?:customer service|sales management|payroll|sales CRM) software)\b/i.test(direct)) groups.add('B2B');
  return [...groups];
}

function offeringPhrase(text) {
  const verb = selling.exec(text);
  if (verb) {
    const object = text.slice(verb.index + verb[0].length).trim()
      .split(/\b(?:directly|to|for|through|via|combining|that|with|alongside|as well as)\b|[.!?;]/i)[0]
      .replace(/[, ]+$/, '').trim();
    if (object && object.length <= 85 && object.split(/\s+/).length <= 12 &&
        !/^(?:online|primarily|exclusively|both|only|products?|services?|solutions?|goods|a platform|the company)$/i.test(object)) return object;
  }
  const category = text.match(/\b(?:enterprise software|business software|software as a service|industrial equipment|consumer products|home cleaning|personal training|CRM software|online store|consumer retail|apparel|footwear|skincare|cookware)\b/i);
  return category?.[0] || '';
}

export function buyerProfile(brief) {
  const facts = [];
  const companyHost = host(brief.website);
  const name = brief.company.trim();
  const namePattern = name && new RegExp('(?<![\\p{L}\\p{N}])' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'giu');
  const overview = brief.sections.find(s => s.title === 'Company overview');
  for (const item of overview?.items || []) {
    if (item.status !== 'verified') continue;
    const citations = brief.sources.filter(s => item.sources.includes(s.id) && host(s.url));
    if (!citations.length) continue;
    const companySource = companyHost && citations.some(s => host(s.url) === companyHost || host(s.url).endsWith('.' + companyHost));
    for (const part of item.text.split(/(?<=[.!?])\s+|\s*;\s*|\s+but\s+/i)) {
      const quote = part.trim();
      if (!quote || quote.length > 650 || quote.endsWith('?') || uncertain.test(quote)) continue;
      const plain = quote.replace(/https?:\/\/\S+/gi, '');
      const text = namePattern ? plain.replace(namePattern, 'the company') : plain;
      if (!companySource && !/^the company\b/i.test(text)) continue;
      if (/\b(?:its|the company['’]s) (?:supplier|partner|competitor)['’s ]+\b/i.test(text)) continue;
      facts.push({ quote, citations, groups: buyerSignals(text), description: offeringPhrase(text), text });
    }
  }
  const business = facts.find(f => f.groups.includes('B2B'));
  const consumer = facts.find(f => f.groups.includes('B2C'));
  const segment = business && consumer ? 'Hybrid' : business ? 'B2B' : consumer ? 'B2C' : 'Unknown';
  const evidence = [...new Set([business, consumer].filter(Boolean))];
  const offering = evidence.find(f => f.description) || facts.find(f => f.description);
  const tags = {};
  for (const group of ['B2B', 'B2C']) {
    const scoped = facts.filter(f => f.groups.includes(group) || (segment === group && !f.groups.length && f.description));
    const text = scoped.map(f => f.text).join(' ');
    tags[group] = Object.keys(industries).filter(tag => industries[tag].test(text));
    // Consumer products sold directly to households are relevant to shopping
    // surveys even where the brief does not establish an online store.
    if (group === 'B2C' && !tags[group].includes('consumer_products') && scoped.some(f => f.description && /\b(?:products|goods)\b/i.test(f.text))) tags[group].push('consumer_products');
  }
  return { segment, evidence, offering, tags };
}

export function commercialHypothesis(profile) {
  const { segment, offering, evidence } = profile;
  if (segment === 'Unknown' || !offering) {
    return { reason: 'The cited overview needs both an offering and an identifiable buyer to support a commercial hypothesis.',
      question: 'What do customers buy from you, and who decides which options to consider?' };
  }
  const software = profile.tags.B2B.includes('software');
  const service = profile.tags.B2C.includes('consumer_services') || /\b(?:service|services|sessions|bookings|appointments|classes)\b/i.test(offering.description);
  const scenarios = {
    B2B: {
      moment: `A buyer considering ${offering.description} might ask an AI assistant to compare suppliers before contacting sales.`,
      outcome: software ? 'A relevant comparison could help the product reach a shortlist for a demo.' : 'A comparison might lead a buyer to include this supplier in a request for a quote.',
      unknown: 'How buyers form a shortlist, whether this supplier appears in answers, and which inquiries become qualified opportunities.',
      question: software ? 'Thinking of a recent qualified demo, how did that buyer decide which products to evaluate?' : 'For the last serious quote request, how did the buyer first put you on the supplier list?'
    },
    B2C: {
      moment: service ? `A customer considering ${offering.description} might compare providers before making an inquiry.` : `A shopper considering ${offering.description} might ask an AI assistant to compare alternatives before visiting a product page.`,
      outcome: service ? 'A relevant comparison could lead to a booking inquiry.' : 'A comparison could lead to a product-page visit and possibly an order.',
      unknown: service ? 'How customers find providers, which sources they trust, and what leads to a booking.' : 'Whether shoppers encounter the brand in answers, visit its pages, or place an order after a comparison.',
      question: service ? 'Thinking of a recent booking, how did the customer choose which provider to contact?' : 'For a recent first-time order, what helped that shopper narrow the options and choose your product?'
    },
    Hybrid: {
      moment: 'An organizational buyer might compare suppliers for a shortlist. An individual customer might compare options for a personal purchase.',
      outcome: 'One path could lead to a sales inquiry and the other to a consumer purchase.',
      unknown: 'Which buyer group to prioritize, how each discovers the offering, and whether either path can be traced to a sale.',
      question: 'Which buyer group should we focus on, and how did a recent customer in that group discover and compare options?'
    }
  };
  return { facts: [...new Set([offering, ...evidence])], ...scenarios[segment] };
}
