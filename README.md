# Sales Command Center Pre-Call AEO Workspace for ChatFeatured AEs

A local, zero dependency preparation workspace built for Account Executives selling **ChatFeatured**. Drop in a prospect's URL to inspect real AI crawler rules, schema, pricing crawlability, verified rivals, and community signals, then turn those findings into broad discovery openers, a chronological opportunity report, and a ChatFeatured demo prompt pack.

> **Honest guardrails by design:** This tool never fabricates AI visibility scores or share of voice percentages. Its job is discovery prep, surfacing verified technical and off site blind spots in minutes so the first five minutes of a call hand off cleanly into a live multi engine **ChatFeatured** demo.

---

## Screenshots (Live Run on Qwertykeys)

### 1. Pre-Call Summary: 30 Second Cheat Sheet + Live Notes
![Pre-Call Summary](docs/screenshots/pre-call-summary.png)

### 2. AEO Opportunity Report: Chronological Call Deck
![AEO Opportunity Report](docs/screenshots/aeo-opportunity-report.png)

### 3. Technical Deep Audit Teardown: 3 Column Scorecard with Inline Outcomes
![Technical Deep Audit Scorecard](docs/screenshots/deep-audit-scorecard.png)

---

## What It Does

1. **Pre-Call Summary:** A 30 second cheat sheet with live **Preparation notes** right beside it, gated SVG charts (*AI Technical Readiness* donut, clickable *Deep Audit Pillar Gap Breakdown*, *AI Crawler Access Matrix*, and *Unbranded Reddit Visibility* when sample size is sufficient), broad discovery openers, and a 3 step *How ChatFeatured wins here* bridge.
2. **AEO Opportunity Report:** Structured in a 5 act sales flow:
   - *Executive Hook & Pulse* → *Market & Competitive Context* → *Commercial Hypothesis & Collapsed Demo Prompt Pack (1 prompt per category, expandable, copy all in one click)* → *Demonstration & Discovery Plan* → *Technical Deep Audit Teardown* (3 column Scorecard with inline `Why it helps` / `Why fix` callouts) → collapsible *Website Signals* & *Sources*.
   - **Integrated Deep Audit:** Clicking **Deep Audit** dispatches a 3 track agentic audit (*Technical & Crawlability*, *Branded Accuracy & Entity*, *Off Site Authority & Social*) and automatically merges verified findings into **Pre-call summary** and **AEO Opportunity Report** with zero repeated sections.
3. **Evidence & Sources:** Complete source register with access dates, excerpts, an evidence breakdown bar, and local run diagnostics.
4. **Export Workflows:** Clean **Print / PDF** export and portable JSON export/import.

---

## Audit Methodology

The workspace uses a **two layer AEO research pipeline** designed to turn public web evidence into credible discovery conversations rather than synthetic scores.

### Layer 1: 30 Second Local Reconnaissance (`lib/`)
- **Per bot AI crawlability and signal extraction:** Evaluates `robots.txt` using longest path rules per crawler (`OAI-SearchBot`, `GPTBot`, `PerplexityBot`, `ClaudeBot`, `Google-Extended`), plus `sitemap.xml`, `JSON-LD` (`Product`, `Offer`, `Organization`), plain HTML pricing visibility, and canonical host checks with SSRF protection.
- **Cross industry channel and offering classification:** Separates **B2B**, **B2C**, and **Hybrid** sales motions using explicit buyer and enabler signals (for example, distinguishing 3PL and fulfillment providers referencing *"your direct to consumer orders"* from DTC retailers), while filtering navigation noise, integration homonyms, and marketing taglines.
- **Passage grounded local AI validation:** When local `qwen3.5:9b` refines summaries, discovery openers, and prompts, deterministic validators reject hallucinated numbers absent from the cited passage and prevent brand names from leaking into unbranded discovery prompts.

### Layer 2: 3 Track Agentic Deep Audit (Adapted from MIT Licensed OpenAEO)
Triggered from inside any brief, the Deep Audit runs three concurrent investigation tracks and merges findings back into **Pre-call summary** and **AEO Opportunity Report**:
1. **Track A (Technical & Crawlability):** Probes the homepage, at least **2 sampled product pages** (preventing false single SKU attribution on template wide schema), and policy/pricing paths for `403`/`404`/`429` limits, Cloudflare challenges, `noindex`, structured data, and `llms.txt` (weighted honestly as a minor signal).
2. **Track B (Off Site Authority & Social):** Evaluates third party roundup omissions (`best <category>`, `<competitor> alternatives`) and recent (`< 18 months`) Reddit/YouTube discussions, distinguishing accurately between **niche and enthusiast unbranded discovery** (Reddit/YouTube) and **mainstream buyer consensus** (editorial roundups, G2/Capterra, and comparison pages).
3. **Track C (Branded Accuracy & Entity Integrity):** Cross checks live pricing, specifications, and warranty terms against public search and review snippets to trace outdated facts, name collisions, and lookalike or clone domains back to their source URLs.

### Prompt Design & Commercial Translation
- **Buyer words vs. category words prompt pack:** Separates every demo prompt pack into **Buyer Problem prompts** (plain English pain, zero vendor jargon), **Late Stage Comparison prompts** (unbranded persona and budget constraints), and **Branded Accuracy checks** (*explicitly excluded from discovery scores*).
- **Plain English commercial outcomes:** Every Scorecard finding pairs technical proof with concise **Why it helps / Impact** and **Why fix / Risk** lines, translating engineering signals into broad AE discovery questions and a concrete handoff into **ChatFeatured** (8 engine scheduled tracking, ChatFeatured Social, human approved MCP/CMS execution, and GA4/GSC/Bing attribution).

---

## Knowledge Base & Freshness Guardrails

The audit engine combines the **OpenAEO Reference Library** (adapted under MIT license from [wespreadjam/openaeo](https://github.com/wespreadjam/openaeo)) with two dated, structured JSON registries:

| Source | Contents | How It Works |
| :--- | :--- | :--- |
| [`skills/enterprise-aeo-audit/references/`](skills/enterprise-aeo-audit/references/) | **35 OpenAEO reference files**: 10 methodology guides (`method/`), 8 fix playbooks (`playbooks/`), 12 vertical case studies (`case-studies/`), and audit templates, paired with [`SKILL.md`](skills/enterprise-aeo-audit/SKILL.md) and [`scripts/quick_crawl.mjs`](skills/enterprise-aeo-audit/scripts/quick_crawl.mjs) | Loaded progressively on demand during every Deep Audit so only the 1 or 2 playbooks and case studies matching the prospect's vertical or finding are pulled into context. |
| [`knowledge/chatfeatured-product-knowledge.json`](knowledge/chatfeatured-product-knowledge.json) | **8 verified ChatFeatured capability and plan limit records** cited directly to `docs.chatfeatured.com` and `chatfeatured.com/pricing` | Every entry carries a `verified` date, explicit `scope` caveat, and hard **`reviewBy` expiry**. Expired plan limits are automatically withheld rather than misquoted. |
| [`knowledge/reviewed-account-sources.json`](knowledge/reviewed-account-sources.json) | **6 curated competitor and category overlap sets** | Scoped with strict `offeringPattern` regexes, explicit `exclusionNote` boundaries, and `reviewBy` dates so unrelated categories never misfire. |

---

## Architecture

- **Zero build stack:** Pure Node.js 22+ (`http` server with strict `Content-Security-Policy`, self hosted `Geist` / `Geist Mono` fonts, zero `npm install` required).
- **Deterministic Rules Fallback + Local AI (`Ollama`):**
  - Deterministic code first fetches and validates public website signals (`robots.txt` per AI bot, `sitemap.xml`, `JSON-LD`, plain HTML pricing, B2B/B2C checkout evidence, and clean category extraction that filters out nav junk, spare parts, and sub brand studios).
  - Local **Ollama (`qwen3.5:9b`)** refines summaries, discovery angles, and prompts. Every model row is validated against source passages so hallucinated numbers or branded leaks into unbranded discovery prompts are automatically rejected.
  - If Ollama is stopped or unavailable, the **deterministic rules engine** produces a complete, cited brief immediately.
- **Agentic Deep Audit (Antigravity Extension):** Runs 3 parallel investigation tracks using the bundled OpenAEO playbooks and `quick_crawl.mjs`, then writes `deep-audit.md` back to the conversation artifact folder, where `server.mjs` automatically ingests it within 5 seconds.
- **Automated Verification:** 74 unit tests (`node --test`) plus a headless Chrome verification suite (`scripts/browser-check.mjs`) covering WCAG AA contrast, responsive widths (`1440 / 1024 / 768 / 375`), hybrid B2B/B2C channel switching, print PDF, and export/import.

---

## Quick Start

Requires **Node.js 22+** (zero external npm packages needed).

```bash
node server.mjs
```

Then open **http://127.0.0.1:4318** (or double click `Launch Sales Command Center.cmd` on Windows).

### Optional: Enable Local AI (Ollama)
```bash
ollama pull qwen3.5:9b
```
Click **Check local model** in the app. Without Ollama running, **Rules only** mode works out of the box.

### Run Tests
```bash
node --test
node scripts/browser-check.mjs
```
