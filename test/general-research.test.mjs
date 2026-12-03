import test from 'node:test';
import assert from 'node:assert/strict';
import {offeringKey,parsePage,collectEvidence,cleanCategory} from '../lib/evidence.mjs';
import {rulesBrief,prepareLocal} from '../lib/local-brief.mjs';
import {opportunityReport} from '../lib/opportunity-report.mjs';
import {verifyCandidate} from '../lib/enrichment.mjs';
import {demoMarkup,reportMarkup,summaryMarkup,parseDeepAudit,isTrueCategory,markdownToHtml} from '../public/report-view.js';
import {searchRedditQuestions,summarizeRedditConsensus} from '../lib/reddit-search.mjs';
import {aiCrawlerAccess,inspectSite} from '../lib/identity.mjs';

test('normalization merges equivalent categories while preserving model and variant distinctions',()=>{
 for(const [a,b] of [['keyboard','Keyboards'],['mouse pad','MousePads'],['gaming mice','Gaming Mouse'],['speaker','Speakers'],['IEM','IEMs'],['Pre-built Keyboard','Pre-built keyboard collection']])assert.equal(offeringKey(a),offeringKey(b));
 for(const [a,b] of [['Neo75','Neo98'],['Neo75 kit','Neo75 prebuilt'],['chairs','chair parts'],['Model X Pro','Model X']])assert.notEqual(offeringKey(a),offeringKey(b));
});
test('normalized channel evidence retains every source and avoids repeating the hypothesis as an opener',()=>{
 const identity={name:'Maker',activity:'Maker supplies keyboards.',approved:'https://maker.com/'};
 const pages=['keyboard','Keyboards'].map((label,i)=>({id:'s'+i,url:'https://maker.com/products/'+i,title:label,accessed:'2026-11-26',families:[label],excerpts:['Our '+label+' for individual shoppers. Add to cart.']}));
 const b=rulesBrief(identity,{pages,gaps:[]});
 assert.deepEqual(b.buyerChannels.B2C.offerings,['keyboard']);
 assert.deepEqual(b.buyerChannels.B2C.familyEvidence[0].sources,['s0','s1']);
 const c=opportunityReport(b).channels.find(c=>c.channel==='B2C');
 assert.ok(!c.opening.includes(c.hypothesis.question));
 assert.ok(!demoMarkup(b,c,[]).includes(c.hypothesis.question));
});
test('product-page titles retain unfamiliar model names without an industry-specific dictionary',()=>{
 const p=parsePage({url:'https://maker.com/products/atlas-42',text:'<html><head><title>Atlas 42 Starter Kit | Maker</title></head><body><main><h1>Atlas 42 Starter Kit</h1><h2>Dual-Mounting System</h2><p>Dual-Mounting System improves typing feel.</p><p>Our configurable system ships ready for assembly.</p></main></body></html>'},'s1');
 assert.ok(p.families.includes('Atlas 42 Starter Kit'));
 assert.ok(!p.families.includes('Dual-Mounting System'));
});
test('collection skips utility, policy and reseller pages while internal comparisons stay out of competition',async()=>{
 const html=(title,body)=>`<html><head><title>${title}</title><meta name="description" content="${title} for individual shoppers."></head><body><main>${body}</main></body></html>`;
 const site={
  '/':html('Maker Keyboards','<a href="/pages/contact-us">Need help?</a><a href="/pages/reseller">Reseller</a><a href="/policies/refund-policy">Refund Policy</a><a href="/products/kit-60">Kit 60 Custom Keyboard (FINAL STOCK)</a><a href="/collections/prebuilt">Prebuilt Keyboards</a>'),
  '/products/kit-60':html('Kit 60 Custom Mechanical Keyboard (FINAL STOCK) | Maker','<p>Kit 60 Custom Mechanical Keyboard features improved acoustics compared to the Kit 65. Sale price $129.00 Regular price $149.00</p><form><button>Add to cart</button></form>'),
  '/collections/prebuilt':html('Prebuilt Keyboards | Maker','<p>Ready-to-use Prebuilt Keyboards. Sale price $169.00</p>')
 };
 const visited=[];
 const packet=await collectEvidence({page:{url:'https://maker.com/',text:site['/']},allowed:()=>true,read:async u=>{visited.push(u);return {url:u,status:200,headers:{'content-type':'text/html'},text:site[new URL(u).pathname]||''};}});
 assert.ok(!visited.some(u=>/contact-us|reseller|refund-policy/.test(u)));
 const identity={name:'Maker',activity:'Maker builds custom and prebuilt mechanical keyboards.',approved:'https://maker.com/',state:'supported'};
 const brief=rulesBrief(identity,packet);
 assert.equal(brief.buyerChannels.B2C.status,'confirmed');
 assert.ok(!brief.sections[1].items.some(i=>i.title==='Candidate mentioned on the official site'));
 assert.ok(brief.sections[0].items.some(i=>/^keyboards?$/i.test(i.title)));
 assert.ok(!brief.sections[0].items.some(i=>/Kit 60 Custom Mechanical Keyboard/.test(i.title)));
 const {preparation,sections}=await prepareLocal(identity,packet,{
  readiness:async()=>({ready:true}),
  infer:async()=>({metrics:{model:'qwen3.5:9b'},draft:{families:[],angles:[],discovery:[
   {passageId:'web2.p1',question:'Which of your buyers choose the Kit 60 custom mechanical keyboard for direct builds?'},
   {passageId:'web3.p1',question:'What do people need to know about Prebuilt Keyboards before ordering?'},
   {passageId:'web2.p1',question:'Which alternatives do buyers compare with Kit 60 versus Prebuilt Keyboards?'},
   {passageId:'web2.p1',question:'What would you want an AI assistant to explain about Kit 60 acoustics?'},
   {passageId:'web3.p1',question:'What outcome would you want from a ChatFeatured demo showing how shoppers pick Prebuilt Keyboards?'}
  ]}})
 });
 assert.equal(preparation.method,'ollama');
 assert.doesNotMatch(sections[3].items[2].text,/versus Prebuilt/);
 assert.match(sections[3].items[4].text,/ChatFeatured demo showing/);
});
test('competitor verification handles pluralization and model-qualified offerings without matching unrelated goods',async()=>{
 const inspect=async url=>({identity:{state:'supported',name:'RivalBoard'},officialPage:()=>({url,title:'RivalBoard Mechanical Keyboards',accessed:'2026-11-26',excerpts:['RivalBoard builds custom mechanical keyboards for enthusiasts.','Shop directly online. Add to cart.']})});
 const ok=await verifyCandidate({url:'https://rivalboard.example.com/'},{website:'https://maker.com/',company:'Maker',channel:'B2C',offering:'Neo98 & Neo75 Prebuilt Mechanical Keyboard'},inspect);
 assert.equal(ok.name,'RivalBoard');
 const unrelated=async url=>({identity:{state:'supported',name:'RivalMugs'},officialPage:()=>({url,title:'Ceramic Mugs',accessed:'2026-11-26',excerpts:['Handmade ceramic coffee mugs for individual shoppers. Add to cart.']})});
 await assert.rejects(verifyCandidate({url:'https://rivalmugs.example.com/'},{website:'https://maker.com/',company:'Maker',channel:'B2C',offering:'Neo98 & Neo75 Prebuilt Mechanical Keyboard'},unrelated),/verify/);
});
test('reddit search filters classifieds and B2C report summarizes opportunity without pasting raw cart text',async()=>{
 const fetcher=async()=>({ok:true,json:async()=>({data:[
  {subreddit:'mechmarket',title:'[US-CA] [H] Angry Miao board [W] PayPal',permalink:'/r/mechmarket/comments/1/x/',selftext:'selling',created_utc:1790000000},
  {subreddit:'MouseReview',title:'Angry miao infinite mouse: is it good?',permalink:'/r/MouseReview/comments/2/y/',selftext:'Thinking about buying this lightweight mouse.',created_utc:1790000000}
 ]})});
 const posts=await searchRedditQuestions('Angry Miao',['Gaming Mouse'],{fetcher});
 assert.equal(posts.length,1);
 assert.equal(posts[0].subreddit,'MouseReview');
 const identity={name:'Maker',activity:'Maker sells keyboards.',approved:'https://maker.com/'};
 const pages=[{id:'w1',url:'https://maker.com/',title:'Maker',accessed:'2026-11-26',families:['Keyboards'],excerpts:['Shop by Category KEYBOARDS Add to cart - $199.00']}];
 const b=rulesBrief(identity,{pages,gaps:[]});
 const r=opportunityReport(b);
 const b2c=r.visible[0];
 assert.ok(!b2c.hypothesis.facts[0].quote.includes('Add to cart'));
 const html=reportMarkup(b,r,'B2C',null,[],()=>'',()=>'');
 assert.match(html,/Core categories:/);
 assert.doesNotMatch(html,/Shop by Category KEYBOARDS Add to cart/);
});
test('per-bot robots, pricing crawlability, Reddit freshness, and branded accuracy prompt work cleanly',async()=>{
 const robots='User-agent: OAI-SearchBot\nDisallow: /\n\nUser-agent: PerplexityBot\nDisallow: /\n\nUser-agent: *\nAllow: /';
 const access=aiCrawlerAccess(robots,'/');
 assert.deepEqual(access.blocked,['OAI-SearchBot','PerplexityBot']);
 assert.ok(access.allowed.includes('GPTBot') && access.allowed.includes('ClaudeBot'));
 const html='<html><head><title>Acme Gear</title><meta name="description" content="Acme Gear makes ergonomic keyboards for Mac users starting at $149.00."><script type="application/ld+json">{"@type":"Product","name":"Acme Board","offers":{"@type":"Offer","price":"149.00"}}</script></head><body><main><h1>Acme Gear</h1><p>Acme Gear makes ergonomic keyboards for Mac users starting at $149.00 with fast direct shipping and two-year warranty coverage for everyday shoppers.</p></main></body></html>';
 const read=async u=>{
  const p=new URL(u).pathname;
  if(p==='/robots.txt')return {url:u,chain:[u],status:200,headers:{'content-type':'text/plain'},text:robots};
  if(p==='/sitemap.xml')return {url:u,chain:[u],status:404,headers:{'content-type':'text/plain'},text:''};
  return {url:u,chain:[u],status:200,headers:{'content-type':'text/html'},text:html};
 };
 const site=await inspectSite('https://acmegear.example.com/',{read});
 const botCheck=site.checks.find(c=>c.kind==='AI crawlers');
 const priceCheck=site.checks.find(c=>c.kind==='Pricing & crawlability');
 assert.equal(botCheck?.status,'inconclusive');
 assert.match(botCheck?.detail,/OAI-SearchBot, PerplexityBot/);
 assert.equal(priceCheck?.status,'observed');
 assert.match(priceCheck?.detail,/plain-HTML pricing text visible.*Product\/Offer JSON-LD present/);
 const staleSummary=summarizeRedditConsensus([{subreddit:'keyboards',title:'Old thread',date:'2022-05-01',year:'2022',stale:true}],'Acme Gear');
 assert.match(staleSummary,/2022/);
 assert.match(staleSummary,/older than 18 months/);
});

test('non-category menu labels are filtered globally and scorecard tables include commercial outcomes',()=>{
 for(const bad of ['Owlab & Percent Studio','Neo Studio','Neo Parts','QK Parts','Spare Parts','60% and less','Under $100','Shop by Layout','Creator Collab']) {
  assert.equal(cleanCategory(bad),false,bad);
  assert.equal(isTrueCategory(bad),false,bad);
 }
 for(const good of ['Keyboards','Keycaps','Keycaps & Switches','Gaming Mouse','Standing Desks','Mechanical Keyboards']) {
  assert.equal(cleanCategory(good),true,good);
  assert.equal(isTrueCategory(good),true,good);
 }
 const html=markdownToHtml('| Area | What\'s Working Well | Needs Improvement & Proof |\n| :--- | :--- | :--- |\n| **Technical & Crawlability** | AI crawlers allowed in robots.txt and sampled product pages emit ProductGroup JSON-LD. | Homepage has 0 JSON-LD; bursts hit 429; policy page 404s. |\n| **Off-Site Authority & Social** | Strong Reddit and YouTube praise on r/MechanicalKeyboards. | Omitted from RTINGS and PC Gamer roundups; zero comparison pages. |');
 assert.match(html,/Why it helps:/);
 assert.match(html,/Why fix:/);
 assert.match(html,/\+ 1 more issue/);
 assert.match(html,/niche and enthusiast buyer prompts/);
 assert.doesNotMatch(html,/already know the brand/);
 const authored=markdownToHtml('| Area | What\'s Working Well | Needs Improvement & Proof |\n| :--- | :--- | :--- |\n| **Technical & Crawlability** | All 5 bots return 200. *Why it helps:* Bots read prices without blocks. | Sitemaps expose drafts. *Why fix:* Draft copies fragment answers. |');
 assert.match(authored,/class="cell-outcome good"><b>Why it helps:<\/b> Bots read prices without blocks\./);
 assert.match(authored,/class="cell-outcome fix"><b>Why fix:<\/b> Draft copies fragment answers\./);
});

test('B2B SaaS pages mentioning call or event speakers do not get tagged as audio hardware',()=>{
 const saasHtml='<html><head><title>NovaCRM — Customizable CRM Platform</title><meta name="description" content="NovaCRM is a modern CRM platform for revenue teams with workflow automation and call recording."></head><body><main><h1>Customizable CRM platform</h1><p>NovaCRM helps sales teams manage deal flow, workflow automation, and identify speakers automatically on recorded customer calls.</p><a href="/events/speakers">Speakers</a></main></body></html>';
 const saas=parsePage({url:'https://novacrm.example.com/',text:saasHtml},'web1');
 assert.equal(saas.families.some(f=>/^speakers?$/i.test(f)),false);
 assert.equal(saas.families.some(f=>/crm platform/i.test(f)),true);
 const audioHtml='<html><head><title>SoundCraft — Hi-Fi Audio Systems</title><meta name="description" content="SoundCraft builds studio speakers and Hi-Fi amplifiers for listeners."></head><body><main><h1>Studio Speakers</h1><p>Explore wireless speakers and Hi-Fi audio systems crafted for studios.</p></main></body></html>';
 const audio=parsePage({url:'https://soundcraft.example.com/',text:audioHtml},'web1');
 assert.equal(audio.families.some(f=>/speakers/i.test(f)),true);
 const crmHtml='<html><head><title>Acme: The CRM for revenue teams</title><meta name="description" content="The real-time CRM for scaling startups and custom deal flow."></head><body><main><h1>The CRM for agentic revenue</h1><h2>perfect pipeline.</h2><p>The CRM for custom deal flow. Integrate with Outreach and Slack.</p><a href="/apps/outreach">Outreach</a><a href="/solutions/startups">Startups</a></main></body></html>';
 const crm=parsePage({url:'https://acme-crm.example.com/',text:crmHtml},'web1');
 assert.equal(crm.families.includes('CRM'),true);
 assert.equal(crm.families.includes('Outreach'),false);
 assert.equal(crm.families.includes('Startups'),false);
 assert.equal(crm.families.includes('perfect pipeline.'),false);
});

test('DevTools and FinTech sites ignore physical-goods homonyms and SaaS nav noise',()=>{
 const devHtml='<html><head><title>MetricPulse — Product Analytics & Feature Flags</title><meta name="description" content="Developer platform for product analytics, feature flags, and session replay."></head><body><main><h1>Product analytics built for engineers</h1><p>Track mouse clicks, keyboard shortcuts, and database tables with product analytics, feature flags, and session replay.</p><a href="/docs">Docs</a><a href="/changelog">Changelog</a><a href="/integrations/slack">Slack</a><a href="/community">Community</a></main></body></html>';
 const dev=parsePage({url:'https://metricpulse.example.com/',text:devHtml},'web1');
 for(const bad of ['Keyboards','Mice','Tables','Docs','Changelog','Slack','Community']) assert.equal(dev.families.some(f=>f.toLowerCase()===bad.toLowerCase()),false,bad);
 for(const good of ['product analytics','feature flags','session replay']) assert.equal(dev.families.some(f=>f.toLowerCase()===good),true,good);
 const finHtml='<html><head><title>LedgerFlow — Corporate Cards & Spend Management</title><meta name="description" content="FinTech platform for spend management, corporate cards, and bill pay for finance teams with AI agents."></head><body><main><h1>Spend management that saves time</h1><p>Automate corporate cards, expense management, accounts payable, and bill pay with AI agents across finance operations.</p><a href="/security">Security</a><a href="/customers">Customers</a><a href="/solutions/finance">Finance</a></main></body></html>';
 const fin=parsePage({url:'https://ledgerflow.example.com/',text:finHtml},'web1');
 for(const bad of ['Security','Customers','Finance','AI agents']) assert.equal(fin.families.some(f=>f.toLowerCase()===bad.toLowerCase()),false,bad);
 for(const good of ['spend management','corporate cards','bill pay','accounts payable']) assert.equal(fin.families.some(f=>f.toLowerCase()===good),true,good);
});

test('B2B 3PL fulfillment, DevTools feature pages, integration mentions, and tagline noise classify cleanly',()=>{
 // 3PL serving DTC brands must confirm B2B and NEVER trigger B2C individual shoppers.
 const tplHtml='<html><head><title>PortFlow — Freight Forwarding & B2B Fulfillment</title><meta name="description" content="Global freight forwarding and customs brokerage for ecommerce brands."></head><body><main><h1>Freight Forwarding</h1><p>Five warehouses reaching 83% of the US with 99% on-time delivery across your direct-to-consumer orders, wholesale, and returns.</p><p>B2B fulfillment and customs brokerage built for growing brands.</p></main></body></html>';
 const tplPage=parsePage({url:'https://portflow.example.com/',text:tplHtml},'web1');
 const tplBrief=rulesBrief({name:'PortFlow',activity:'Freight forwarding and fulfillment for ecommerce brands.',approved:'https://portflow.example.com/'},{pages:[tplPage],gaps:[]});
 assert.equal(tplBrief.buyerChannels.B2B.status,'confirmed');
 assert.equal(tplBrief.buyerChannels.B2C.status,'not established');
 assert.equal(tplBrief.buyerChannels.B2B.offerings.some(o=>/freight forwarding/i.test(o)),true);

 // Single-channel B2B DevTools propagates feature-page offerings even when feature pages omit "enterprise".
 const devHome=parsePage({url:'https://devsuite.example.com/enterprise',text:'<html><head><title>DevSuite Enterprise</title><meta name="description" content="Enterprise-grade SOC 2 analytics for engineering teams."></head><body><main><h1>Enterprise</h1><p>Built for enterprises with SSO and SAML.</p></main></body></html>'},'web1');
 const devReplay=parsePage({url:'https://devsuite.example.com/session-replay',text:'<html><head><title>Session Replay</title><meta name="description" content="Watch user recordings with Session Replay."></head><body><main><h1>Session Replay</h1><p>Debug UI bugs faster with session replay and error tracking.</p></main></body></html>'},'web2');
 const devBrief=rulesBrief({name:'DevSuite',activity:'Developer analytics suite.',approved:'https://devsuite.example.com/'},{pages:[devHome,devReplay],gaps:[]});
 assert.equal(devBrief.buyerChannels.B2B.status,'confirmed');
 assert.equal(devBrief.buyerChannels.B2C.status,'not established');
 assert.equal(devBrief.buyerChannels.B2B.offerings.some(o=>/session replay/i.test(o)),true);
 assert.equal(devBrief.buyerChannels.B2B.offerings.some(o=>/error tracking/i.test(o)),true);

 // Tagline clauses, ERP sync mentions, passing procurement mentions, and plural card duplicates stay clean.
 const finNoise=parsePage({url:'https://spendco.example.com/',text:'<html><head><title>SpendCo — Corporate Cards & Spend Management</title><meta name="description" content="Spend management and corporate cards for finance teams."></head><body><main><h2>Systems that never spoke</h2><p>Systems that never spoke now connect via ERP accounting sync.</p><h2>AI-first platform capabilities</h2><p>AI-first platform capabilities sail through security and procurement reviews.</p><p>Issue corporate cards or a single corporate card with automated spend management.</p></main></body></html>'},'web1');
 for(const bad of ['Systems that never spoke','AI-first platform capabilities','ERP','ERP accounting sync','Procurement']) {
  assert.equal(finNoise.families.some(f=>f.toLowerCase()===bad.toLowerCase()),false,bad);
 }
 assert.equal(offeringKey('Corporate Cards'),offeringKey('corporate card'));
});

test('Competitive context stays rules-based initially and upgrades fluidly from Deep Audit rivals',()=>{
 const identity={name:'shifubuy.com',activity:'Taobao and 1688 China shopping agent service.',approved:'https://www.shifubuy.com/'};
 const pages=[{id:'web1',url:'https://www.shifubuy.com/',title:'shifubuy',accessed:'2026-12-03',families:[],excerpts:['Taobao and 1688 China shopping agent service.']}];
 const b=rulesBrief(identity,{pages,gaps:[]});
 const beforeSummary=summaryMarkup(b);
 assert.match(beforeSummary,/Initial local scan stays rules-based/);
 assert.match(beforeSummary,/Deep Audit/);
 const md=`## Executive Verdict\nShifuBuy loses unbranded China shopping agent discovery to Superbuy and Sugargoo because its JS-only shell hides content from AI crawlers.\n\n## Audit Scorecard\n| Area | What's Working Well | Needs Improvement & Proof |\n| :--- | :--- | :--- |\n| **Technical & Crawlability** | OAI-SearchBot allowed. | JS-only shell hides body copy. |\n\n## Competitors Observed\n- **Superbuy** — Dominates "best Taobao agent" roundups and Reddit guides ([Reddit](https://reddit.com/r/taobao)).\n- **Sugargoo** — Frequently recommended for 1688 parcel consolidation ([Guide](https://example.com/guide)).\n- **CSSBuy** — Cited in shipping fee comparison tables.\n\n## Demo Prompt Pack\n### Buyer-Problem Prompts\n1. What is the safest shopping agent to buy from Taobao and ship to the US?\n`;
 const parsed=parseDeepAudit(md);
 assert.equal(parsed.competitors.length,3);
 assert.equal(parsed.competitors[0].name,'Superbuy');
 assert.doesNotMatch(parsed.technicalMarkdown,/Competitors Observed/);
 b.deepAudit={status:'complete',markdown:md,updatedAt:'2026-12-03T05:00:00Z'};
 const afterSummary=summaryMarkup(b);
 assert.match(afterSummary,/Superbuy/);
 assert.match(afterSummary,/Sugargoo/);
 assert.match(afterSummary,/vs\. Superbuy &amp; Sugargoo/);
 const afterReport=reportMarkup(b,opportunityReport(b),'',null,[],()=>'',()=>'');
 assert.match(afterReport,/Competitive context \(Deep Audit\)/);
 assert.match(afterReport,/Superbuy/);
 assert.match(afterReport,/safest shopping agent to buy from Taobao/);
});
