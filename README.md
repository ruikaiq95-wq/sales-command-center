# Sales Command Center — Pre-Call AEO Workspace for ChatFeatured AEs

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
4. **One-Click Workflows** — **Copy for HubSpot**, clean **Print / PDF** export, portable JSON export/import, and offline sample briefs.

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
Click **Check local model** in the app. Without Ollama running, **Rules only** mode works out of the box—and the included **Offline examples** (*HubSpot*, *Lodge*, *Hybrid equipment*, *Palletry*) let you explore every view immediately with zero network calls.

### Run Tests
```bash
node --test
node scripts/browser-check.mjs
```
