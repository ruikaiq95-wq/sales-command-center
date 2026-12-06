# Sales Command Center: Pre-Call AEO Workspace for ChatFeatured AEs

A local, zero dependency pre-call prep workspace for **ChatFeatured** Account Executives. Drop in any prospect URL (DTC or B2B) to inspect live AI crawler rules, schema, pricing crawlability, rivals, and community signals, then hand off cleanly into a live multi engine **ChatFeatured** demo.

> **No fake scores:** Never fabricates AI visibility or share of voice numbers. Every finding links to verified live evidence so AEs walk into inbound calls prepared in minutes (and can reuse the same teardowns for targeted outbound).

---

## Screenshots (Live Run on Qwertykeys)

### 1. Pre-Call Summary + Live Notes
![Pre-Call Summary](docs/screenshots/pre-call-summary.png)

### 2. AEO Opportunity Report
![AEO Opportunity Report](docs/screenshots/aeo-opportunity-report.png)

### 3. Technical Deep Audit Scorecard
![Technical Deep Audit Scorecard](docs/screenshots/deep-audit-scorecard.png)

---

## What It Does

1. **Pre-Call Summary:** 30 second cheat sheet with live **Preparation notes**, gated SVG charts (*AI Technical Readiness*, clickable *Deep Audit Pillar Gaps*, *AI Crawler Access Matrix*, *Unbranded Reddit Visibility*), broad discovery openers, and a 3 step ChatFeatured close plan.
2. **AEO Opportunity Report:** 5 act call deck (*Executive Hook* → *Competitive Context* → *Demo Prompt Pack* → *Discovery Plan* → *3 Column Deep Audit Scorecard* with inline `Why it helps` / `Why fix` outcomes) plus collapsible *Website Signals* and *Sources*.
3. **Evidence & Sources:** Full source register with access dates, excerpts, and local run diagnostics.
4. **Exports:** Clean **Print / PDF** and portable **Export / Import JSON**.

---

## Why This Matters

- **Faster inbound conversion at high volume:** Cuts pre-call research from 30+ minutes to ~2 minutes so AEs walk into back to back inbound discovery calls knowing the prospect's real crawler, schema, and off site blind spots.
- **Credibility with sharp buyers:** Leading with verified live URLs instead of fabricated "AI visibility scores" builds immediate trust with CMOs and technical leads, and hands off naturally into a live multi engine **ChatFeatured** demo.
- **Ready for surgical outbound:** Whenever there is bandwidth beyond inbound, the same workflow generates a clean 1 page PDF teardown grounded in real technical and citation gaps rather than generic cold emails.

---

## Audit Methodology

### Layer 1: 30 Second Local Scan (`lib/`)
- **Technical & crawl signals:** Checks per bot `robots.txt` (`OAI-SearchBot`, `GPTBot`, `PerplexityBot`, `ClaudeBot`, `Google-Extended`), `sitemap.xml`, `JSON-LD`, plain HTML pricing, and JS only SPA shells.
- **Channel & category extraction:** Separates B2B, B2C, and Hybrid motions while filtering nav noise, marketing taglines, and integration homonyms.
- **Grounded local AI:** Optional local **Ollama (`qwen3.5:9b`)** refines copy and prompts; deterministic validators reject ungrounded numbers and keep brand names out of unbranded prompts.

### Layer 2: 1 Click Agentic Deep Audit
Runs three parallel tracks and merges results directly into **Pre-call summary** and **AEO Opportunity Report** (with zero repeated sections):
1. **Technical & Crawlability:** Probes homepage, 2+ product pages, and policy/pricing URLs via `quick_crawl.mjs` (automatically triggers a headless browser subagent only if a JS only SPA shell is detected).
2. **Off Site Authority & Competitors:** Maps roundup omissions (`best <category>`, alternatives) and recent Reddit/YouTube threads, syncing live rivals directly into **Competitive context**.
3. **Branded Accuracy & Entity:** Flags outdated third party pricing/specs, name collisions, and clone domains.

Every demo pack splits **Buyer Problem prompts** (plain English pain), **Late Stage Comparison prompts**, and **Branded Accuracy checks** (kept out of discovery scores).

---

## Knowledge Base

| Source | Contents | Role |
| :--- | :--- | :--- |
| [`skills/enterprise-aeo-audit/`](skills/enterprise-aeo-audit/) | **15 active OpenAEO playbooks, method guides & case studies** (MIT licensed from [wespreadjam/openaeo](https://github.com/wespreadjam/openaeo)) + `SKILL.md`, `quick_crawl.mjs`, and `validate_audit.mjs` | Loaded selectively on demand during Deep Audits; mechanical formatting and guardrail rules are enforced in code by `validate_audit.mjs`. |
| [`knowledge/chatfeatured-product-knowledge.json`](knowledge/chatfeatured-product-knowledge.json) | **8 dated ChatFeatured capability & plan limit records** (`docs.chatfeatured.com`) | Hard `reviewBy` expiry automatically withholds stale limits. |
| [`knowledge/reviewed-account-sources.json`](knowledge/reviewed-account-sources.json) | **6 scoped category competitor sets** | Regex guarded overlaps with explicit exclusions and review dates. |

---

## Stack & Verification

- **Zero dependencies:** Pure Node.js 22+ (`http` server, strict CSP, self hosted `Geist` / `Geist Mono` fonts, zero `npm install`).
- **Local AI + Rules fallback:** Works out of the box in **Rules only** mode; optional **Ollama (`qwen3.5:9b`)** enhances synthesis locally.
- **Tests:** 75 unit tests (`node --test`) + headless Chrome E2E (`scripts/browser-check.mjs`) covering WCAG AA contrast, responsive widths (`1440 / 1024 / 768 / 375`), hybrid channel switching, print PDF, and export/import.

---

## Quick Start

Requires **Node.js 22+**:

```bash
node server.mjs
```

Open **http://127.0.0.1:4318** (or double click `Launch Sales Command Center.cmd` on Windows).

```bash
# Optional: enable local AI
ollama pull qwen3.5:9b

# Run tests
node --test
node scripts/browser-check.mjs
```
