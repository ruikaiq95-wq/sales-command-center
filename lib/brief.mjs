import {validMetadata} from './metadata.mjs';
export const sections = ['Company overview', 'Competitive landscape', 'AEO opportunity hypotheses', 'Discovery preparation', 'Demo preparation', 'Commercial qualification'];
export const item = (title, text, status = 'hypothesis', sources = []) => ({ title, text, status, sources });
export const productSource = { id: 'cf', title: 'ChatFeatured official documentation', url: 'https://docs.chatfeatured.com/', accessed: '2026-11-24' };

export function website(value) {
  let u;
  try { u = new URL(value.includes('://') ? value : `https://${value}`); } catch { throw new Error('Enter a valid company website.'); }
  if (!['https:', 'http:'].includes(u.protocol) || !u.hostname.includes('.') || u.username || u.password) throw new Error('Use a public HTTP or HTTPS website without credentials.');
  return u.href;
}
function string(value, label, max = 10000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`Invalid ${label}.`);
  return value.trim();
}
export function validateBrief(raw) {
  if (!raw || raw.schemaVersion !== 1) throw new Error('Expected a version 1 research brief.');
  const company = string(raw.company, 'company', 160);
  const url = website(string(raw.website, 'website', 2000));
  if (!Array.isArray(raw.sources) || raw.sources.length > 100) throw new Error('Invalid sources.');
  const sources = raw.sources.map(s => ({ id: string(s.id, 'source ID', 80), title: string(s.title, 'source title', 300), url: website(string(s.url, 'source URL', 2000)), accessed: string(s.accessed, 'access date', 10), ...(s.excerpts ? {excerpts:(()=>{
    if(!Array.isArray(s.excerpts)||s.excerpts.length>16) throw Error('Invalid source excerpts.');
    return s.excerpts.map(v=>string(v,'source excerpt',500));})()} : {}), ...(s.published ? {published:string(s.published,'publication date',10)} : {}), ...(s.publisher ? {publisher:string(s.publisher,'publisher',180)} : {}), ...(s.scope ? {scope:string(s.scope,'source scope',350)} : {}) }));
  if (new Set(sources.map(s => s.id)).size !== sources.length || sources.some(s => !/^\d{4}-\d{2}-\d{2}$/.test(s.accessed) || Number.isNaN(Date.parse(s.accessed)))) throw new Error('Source IDs must be unique and dates must use YYYY-MM-DD.');
  for (const source of sources) if (source.published && !/^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/.test(source.published)) throw Error('Invalid publication date.');
  if (!Array.isArray(raw.sections) || raw.sections.length !== 6) throw new Error('All six brief sections are required.');
  const normalized = sections.map((title, index) => {
    const s = raw.sections[index];
    if (s.title !== title || !Array.isArray(s.items) || !s.items.length || s.items.length > 30) throw new Error(`Invalid section: ${title}.`);
    return { title, items: s.items.map(i => {
      if (!['verified', 'hypothesis', 'missing', 'provided'].includes(i.status)) throw new Error('Invalid evidence status.');
      if (!Array.isArray(i.sources) || i.sources.some(id => !sources.find(s => s.id === id))) throw new Error('Every citation must reference a source.');
      if (i.status === 'verified' && !i.sources.length) throw new Error('Verified facts require sources.');
      return item(string(i.title, 'item title', 300), string(i.text, 'item text'), i.status, i.sources);
    }) };
  });
  if (normalized[3].items.length !== 5) throw new Error('Discovery preparation must contain exactly five questions.');
  return { schemaVersion: 1, company, website: url, mode: 'imported', ...validMetadata(raw,url,sources), sources, sections: normalized, notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 20000) : '' };
}

export function generateBrief(input) {
  const company = string(input.company, 'company', 160), url = website(string(input.website, 'website', 2000));
  const context = typeof input.context === 'string' ? input.context.trim().slice(0, 2000) : '';
  const focus = context || `${company}'s priority product and buyer segment (confirm on the call)`;
  return {
    schemaVersion: 1, company, website: url, mode: 'offline', notes: '', sources: [productSource],
    sections: [
      { title: sections[0], items: [item('Account supplied by you', `${company} · ${url}. Website ownership has not been independently verified.`, 'provided'), ...(context ? [item('Your account context', context, 'provided')] : []), item('Company research needed', 'Confirm what the company sells, its target customers, revenue model, geography, and recent public developments from official product, pricing, and company pages.', 'missing')] },
      { title: sections[1], items: [item('Competitor evidence needed', `Identify alternatives buyers consider alongside ${company}. Compare product and audience overlap using both vendors’ official pages; confirm the actual shortlist in discovery. No competitors or rankings have been inferred from the company name.`, 'missing')] },
      { title: sections[2], items: [item('Category discovery', `Candidate buyer question: “Which solutions should I consider for ${focus}?” Test a small, agreed prompt set by market and engine; no AI answers have been collected.`), item('Comparison intent', `Candidate buyer question: “How does ${company} compare with alternatives for my needs?” A useful hypothesis is that evidence-rich comparison content may support evaluation. Validate competitors and actual citations first.`), item('Trust and implementation', `Candidate buyer question: “What evidence, integrations and implementation effort should I evaluate before choosing ${company}?” Review whether public pages answer this clearly. This is not a finding about the website.`)] },
      { title: sections[3], items: [
        item('Business challenge', `For ${focus}, where do buyers struggle to discover or understand your offer today?`),
        item('Commercial value', `Which pipeline or revenue outcome would make improved discovery worthwhile for ${company}, and how is that outcome measured?`),
        item('Existing workflow', 'How do marketing, content and analytics teams currently track AI mentions and referrals, and who acts on the findings?'),
        item('Decision criteria', 'Which engines, markets, reporting requirements and integrations must a pilot cover, and who signs off on success?'),
        item('Buying process', 'What budget, owner, implementation capacity and decision date would be available if a pilot demonstrates value?')
      ] },
      { title: sections[4], items: [item('Prompt tracking and cited sources', 'ChatFeatured documents tracking buyer prompts, brand mentions and cited pages across supported engines.', 'verified', ['cf']), item('Suggested demo path', `Start with one agreed question relevant to ${company}. Show how prompt results and citations inform a content discussion; then show the site audit and article workflow only if those needs emerge. Fit is a hypothesis, not a prospect finding.`, 'hypothesis', ['cf']), item('Site audit and articles', 'ChatFeatured documents site audits and article creation/publishing. Confirm current plan availability and demonstrate with authorized sample data.', 'verified', ['cf'])] },
      { title: sections[5], items: [item('Baseline and attribution', 'Missing: qualified visits and leads by source, current AI referral measurement, conversion rates, attribution window, and baseline period. Owner: marketing analytics.', 'missing'), item('Unit economics', 'Missing: average deal value, gross margin, win rate, retention or repeat purchase, and sales cycle. Owner: sales operations / finance.', 'missing'), item('Investment and capacity', 'Missing: subscription quote, implementation and content costs, staff hours, budget holder, evaluation period, and acceptable payback. Owner: finance / marketing lead.', 'missing'), item('ROI guardrail', 'Do not equate brand mentions with revenue. Agree an incremental attribution method and scenario assumptions before building a business case; no uplift or ROI is estimated here.', 'hypothesis')] }
    ]
  };
}

export function exampleBrief() {
  const b = generateBrief({ company: 'HubSpot', website: 'https://www.hubspot.com', context: 'CRM and customer platform for marketing, sales and service teams' });
  b.mode = 'example';
  b.sources.push(
    { id: 'hs', title: 'HubSpot product overview', url: 'https://www.hubspot.com/products', accessed: '2026-11-24' },
    { id: 'sf', title: 'Salesforce sales software', url: 'https://www.salesforce.com/sales/', accessed: '2026-11-24' },
    { id: 'pd', title: 'Pipedrive sales CRM', url: 'https://www.pipedrive.com/', accessed: '2026-11-24' }
  );
  b.sections[0].items = [item('What they sell', 'HubSpot presents a customer platform combining marketing, sales and customer service software.', 'verified', ['hs']), item('Buyer fit', 'Marketing, sales and service leaders are plausible stakeholders based on the product scope; validate the specific segment and buying team.', 'hypothesis', ['hs']), item('Business model and current priorities', 'Confirm subscription packaging, account-specific commercial priorities, budget and recent company developments. These have not been researched in this example.', 'missing')];
  b.sections[1].items = [item('Salesforce · potential overlap', 'Salesforce offers sales CRM software. Overlap with HubSpot’s sales offering makes it a plausible comparison candidate; this is not evidence that a particular buyer is evaluating both.', 'hypothesis', ['hs', 'sf']), item('Pipedrive · potential overlap', 'Pipedrive offers sales pipeline and CRM software. It may overlap in sales CRM evaluations; validate buyer segment and shortlist. No ranking is asserted.', 'hypothesis', ['hs', 'pd'])];
  b.sections[3].items[0] = item('Business challenge', 'When a growing company is choosing its first CRM, what should buyers understand about HubSpot before they ask for a demo?', 'hypothesis', ['hs']);
  b.sections[3].items[1] = item('Commercial value', 'Which outcome would make better CRM discovery valuable to your team: more qualified demo requests, or more evaluations in a particular segment?');
  b.sections[4].items[1] = item('Suggested demo path', 'Ask the buyer to pick a CRM comparison question. Use sample results to walk through the cited pages and discuss which page the content team would want buyers to find.', 'hypothesis', ['cf', 'hs']);
  b.sections[5].items[0] = item('Baseline and attribution', 'Which CRM buyer segment and conversion event would the marketing team use to judge a pilot?', 'missing');
  return b;
}
