# Sales Command Center Pre-Call AEO Workspace for ChatFeatured AEs

A local-first, zero-dependency pre-call preparation workspace built for Account Executives selling **ChatFeatured**. Drop in a prospect's URL to inspect real AI crawler rules, schema, pricing crawlability, verified rivals, and community signals—then turn those verified findings into broad discovery openers, a chronological opportunity report, and a ready-to-paste ChatFeatured demo prompt pack.

> **Honest guardrails by design:** This tool never fabricates AI visibility scores or share-of-voice percentages. Its job is pre-call discovery prep—surfacing verified technical and off-site blind spots in minutes so the first five minutes of a call hand off cleanly into a live multi-engine **ChatFeatured** demo.

---

## Screenshots (Live Run on Qwertykeys)

### 1. Pre-Call Summary — 30-Second Cheat Sheet + Live Notes
![Pre-Call Summary](docs/screenshots/pre-call-summary.png)

### 2. AEO Opportunity Report — Chronological Call Deck
![AEO Opportunity Report](docs/screenshots/aeo-opportunity-report.png)

### 3. Technical Deep Audit Tear-Down — 3-Column Scorecard with Inline Outcomes
![Technical Deep Audit Scorecard](docs/screenshots/deep-audit-scorecard.png)

---

## What It Does

1. **Pre-Call Summary** — 30-second pre-dial cheat sheet with live **Preparation notes** right beside it, gated prospect-impact SVG graphs (*AI Technical Readiness* donut, clickable *Deep Audit Pillar Gap Breakdown*, *AI Crawler Access Matrix*, and *Unbranded Reddit Visibility* when sample size is sufficient), broad open-ended discovery openers, and a 3-step *How ChatFeatured wins here* bridge.
2. **AEO Opportunity Report** — Structured in a 5-act sales flow:
   - *Executive Hook & Pulse* → *Market & Competitive Context* → *Commercial Hypothesis & Collapsed Demo Prompt Pack (1 prompt per category, expandable, 1-click copy all)* → *Demonstration & Discovery Plan* → *Technical Deep Audit Tear-Down* (3-column Scorecard with inline `Why it helps` / `Why fix` callouts) → collapsible *Website Signals* & *Sources*.
   - **One-click Deep Audit integration:** Clicking **Deep Audit** dispatches a 3-track agentic audit (*Technical & Crawlability*, *Branded Accuracy & Entity*, *Off-Site Authority & Social*) and automatically merges verified findings into **Pre-call summary** and **AEO Opportunity Report** with zero repeated sections.
3. **Evidence & Sources** — Complete source register with access dates, excerpts, an evidence breakdown bar, and local run diagnostics.
4. **One-Click Workflows** — Clean **Print / PDF** export and portable JSON export/import.

---

## Audit Methodology

The workspace uses a **two-layer AEO research pipeline** designed to turn public web evidence into credible discovery conversations—never synthetic scores.

### Layer 1: 30-Second Local Pre-Call Reconnaissance (`lib/`)
- **Per-bot AI crawlability & signal extraction:** Evaluates `robots.txt` using longest-path rules per crawler (`OAI-SearchBot`, `GPTBot`, `PerplexityBot`, `ClaudeBot`, `Google-Extended`), plus `sitemap.xml`, `JSON-LD` (`Product`, `Offer`, `Organization`), plain-HTML pricing visibility, and SSRF-safe canonical host checks.
- **Cross-industry channel & offering classification:** Separates **B2B**, **B2C**, and **Hybrid** sales motions using explicit buyer and enabler signals (for example, distinguishing 3PL/fulfillment providers referencing *"your direct-to-consumer orders"* from DTC retailers), while filtering navigation noise, integration homonyms, and marketing taglines.
- **Passage-grounded local AI validation:** When on-device `qwen3.5:9b` refines summaries, discovery openers, and prompts, deterministic validators reject hallucinated numbers absent from the cited passage and prevent brand names from leaking into unbranded discovery prompts.

### Layer 2: 3-Track Agentic Deep Audit (Adapted from MIT-Licensed OpenAEO)
Triggered from inside any brief, the Deep Audit runs three concurrent investigation tracks and merges findings back into **Pre-call summary** and **AEO Opportunity Report**:
1. **Track A — Technical & Crawlability:** Probes the homepage, at least **2 sampled product pages** (preventing false single-SKU attribution on template-wide schema), and policy/pricing paths for `403`/`404`/`429` limits, Cloudflare challenges, `noindex`, structured data, and `llms.txt` (weighted honestly as a minor signal).
2. **Track B — Off-Site Authority & Social:** Evaluates third-party roundup omissions (`best <category>`, `<competitor> alternatives`) and `<18-month` Reddit/YouTube discussions—distinguishing accurately between **niche/enthusiast unbranded discovery** (Reddit/YouTube) and **mainstream buyer consensus** (editorial roundups, G2/Capterra, and comparison pages).
3. **Track C — Branded Accuracy & Entity Integrity:** Cross-checks live pricing, specifications, and warranty terms against public search/review snippets to trace outdated facts, name collisions, and lookalike/clone domains back to their source URLs.

### Prompt Design & Commercial Translation
- **Buyer-words vs. category-words prompt pack:** Separates every demo prompt pack into **Buyer-Problem prompts** (plain-English pain, zero vendor jargon), **Late-Stage Comparison prompts** (unbranded persona/budget constraints), and **Branded Accuracy checks** (*explicitly excluded from discovery scores*).
- **Plain-English commercial outcomes:** Every Scorecard finding pairs technical proof with concise **Why it helps / Impact** and **Why fix / Risk** lines—translating engineering signals into broad, non-jargon AE discovery questions and a concrete handoff into **ChatFeatured** (8-engine scheduled tracking, ChatFeatured Social, human-approved MCP/CMS execution, and GA4/GSC/Bing attribution).

---

## Knowledge Base & Freshness Guardrails (`knowledge/`)

Instead of hardcoding product claims or industry stats into prompt text, the workspace loads three structured, source-cited JSON registries with built-in staleness checks:

| File | Contents | Built-In Guardrail |
| :--- | :--- | :--- |
| [`knowledge/chatfeatured-product-knowledge.json`](knowledge/chatfeatured-product-knowledge.json) | **8 verified ChatFeatured capability & plan-limit records** cited directly to `docs.chatfeatured.com` and `chatfeatured.com/pricing` | Every entry carries a `verified` date, explicit `scope` caveat, and hard **`reviewBy` expiry**—expired plan limits are automatically withheld rather than misquoted |
| [`knowledge/market-signals.json`](knowledge/market-signals.json) | **20 primary research studies** and **45 structured market signals** (`G2`, `Gartner`, `McKinsey`, `6sense`, `Wynter`, `Adobe`, `Pew`, `Semrush`, `Similarweb`, `Ahrefs`, `HubSpot`, `Usermaven`) | Tagged with sample size, fieldwork dates, study population, and limitations; matched strictly to the prospect's confirmed channel (`B2B`/`B2C`/`Hybrid`) under a 180-day review clock and never mixed with prospect audit data |
| [`knowledge/reviewed-account-sources.json`](knowledge/reviewed-account-sources.json) | **6 curated competitor & category overlap sets** | Scoped with strict `offeringPattern` regexes, explicit `exclusionNote` boundaries, and `reviewBy` dates so unrelated categories never false-match |

---

## Architecture

- **Zero-build stack:** Pure Node.js 22+ (`http` server with strict `Content-Security-Policy`, self-hosted `Geist` / `Geist Mono` fonts, zero `npm install` required).
- **Deterministic Rules Fallback + Local AI (`Ollama`):**
  - Deterministic code first fetches and validates public website signals (`robots.txt` per AI bot, `sitemap.xml`, `JSON-LD`, plain-HTML pricing, B2B/B2C checkout evidence, and clean category extraction that filters out nav junk, spare parts, and sub-brand studios).
  - On-device **Ollama (`qwen3.5:9b`)** refines summaries, discovery angles, and prompts—every model row is validated against source passages so hallucinated numbers or branded leaks into unbranded discovery prompts are automatically rejected.
  - If Ollama is stopped or unavailable, the **deterministic rules engine** produces a complete, citation-backed brief immediately.
- **Agentic Deep Audit (Antigravity Add-On):** Runs 3 parallel investigation tracks (multi-page technical probe, branded accuracy/domain split checks, and off-site editorial roundup vs. Reddit/YouTube gap analysis) and writes `deep-audit.md` back to the conversation artifact folder, where `server.mjs` automatically ingests it within 5 seconds.
- **Automated Verification:** 78 unit tests (`node --test`) plus a headless Chrome end-to-end suite (`scripts/browser-check.mjs`) verifying WCAG AA contrast, responsive widths (`1440 / 1024 / 768 / 375`), hybrid B2B/B2C channel switching, print PDF, and export/import.

---

## Quick Start

Requires **Node.js 22+** (zero external npm packages needed).

```bash
node server.mjs
```

Then open **http://127.0.0.1:4318** (or double-click `Launch Sales Command Center.cmd` on Windows).

### Optional: Enable On-Device Local AI (Ollama)
```bash
ollama pull qwen3.5:9b
```
Click **Check local model** in the app. Without Ollama running, **Rules only** mode works out of the box.

### Run Tests
```bash
node --test
node scripts/browser-check.mjs
```
