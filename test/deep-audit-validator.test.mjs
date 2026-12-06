import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAuditMarkdown } from '../skills/enterprise-aeo-audit/scripts/validate_audit.mjs';

const validDossier = `# Enterprise AEO Deep Audit: Acme

## Executive Verdict

Acme has open AI crawler access, but missing comparison pages and unlisted renewal fees let rivals and Reddit frame buyer answers.

## Audit Scorecard

| Area | What's Working Well | Needs Improvement & Proof |
| :--- | :--- | :--- |
| **Technical & Crawlability** | All 5 AI bots allowed ([robots.txt](https://acme.com/robots.txt)). **Why it helps:** Bots crawl pages cleanly. | Default sitemap returns HTML ([sitemap](https://acme.com/sitemap.xml)). **Why fix:** Crawlers miss key pages. |
| **Branded Accuracy & Entity** | Core tiers visible on [Pricing](https://acme.com/pricing). **Why it helps:** Accurate baseline specs. | Renewal fees omitted ([Reddit](https://reddit.com/r/saas)). **Why fix:** AI echoes guesswork. |
| **Off-Site Authority & Social** | Strong Reddit praise on [r/saas](https://reddit.com/r/saas). **Why it helps:** Drives niche discovery. | Omitted from [G2](https://g2.com/categories/crm). **Why fix:** Mainstream prompts default to rivals. |

## Competitors Observed

- **RivalOne** — Frequently recommended in enterprise roundups ([G2](https://g2.com/categories/crm)).
- **RivalTwo** — Cited for mid-market workflows ([Review](https://example.com/review)).
- **RivalThree** — Highlighted on Reddit comparisons ([Reddit](https://reddit.com/r/saas)).

## Top 5 Ranked Pre-Call Talk Tracks

1. **Unlisted renewal fees shape Reddit answers** — Buyers see surprise fees ([Reddit](https://reddit.com/r/saas)).
   **AE question:** "How often do prospects bring up renewal pricing questions before talking with sales?"
2. **Missing mainstream roundup presence** — Rivals lead G2 roundups ([G2](https://g2.com/categories/crm)).
   **AE question:** "Which competitors show up most often when buyers ask AI tools to shortlist vendors?"
3. **Broken default sitemap** — Crawlers hit HTML instead of XML ([Sitemap](https://acme.com/sitemap.xml)).
   **AE question:** "Does your growth team track how reliably AI crawlers index new product pages?"

## Demo Prompt Pack

**Buyer-Problem Prompts**
1. How can a 200-person team automate approval workflows without adding headcount?
2. What is the cleanest way to consolidate vendor approvals and ERP sync?
3. How do finance teams stop duplicate SaaS renewals automatically?

**Late-Stage Comparison Prompts**
4. Compare the best spend platforms for multi-entity mid-market teams.
5. What are the strongest alternatives to RivalOne for strict budget controls?

**Branded Accuracy Checks (Excluded from Discovery Score)**
6. What does Acme charge for annual platform fees and procurement add-ons?

## How ChatFeatured Closes the Loop

- **8-Engine Scheduled Tracking:** Benchmarks Acme vs. RivalOne weekly.
- **MCP / CMS Execution:** Ships fixed sitemap and comparison tables.

## Scope & Limits

Single-day public-web pre-call snapshot; not a geo-neutral multi-engine share-of-voice measurement.
`;

test('validateAuditMarkdown accepts a clean dossier and rejects mechanical violations', () => {
  assert.deepEqual(validateAuditMarkdown(validDossier), { ok: true, errors: [] });

  const bareUrl = validDossier.replace('[G2](https://g2.com/categories/crm)', 'https://g2.com/categories/crm');
  const r1 = validateAuditMarkdown(bareUrl);
  assert.equal(r1.ok, false);
  assert.ok(r1.errors.some(e => /bare URL/i.test(e)));

  const jargonVerdict = validDossier.replace('missing comparison pages', 'missing JSON-LD and FAQPage');
  const r2 = validateAuditMarkdown(jargonVerdict);
  assert.equal(r2.ok, false);
  assert.ok(r2.errors.some(e => /technical jargon/i.test(e)));

  const fakeSov = validDossier + '\nAcme currently holds 14% share of voice.\n';
  const r3 = validateAuditMarkdown(fakeSov);
  assert.equal(r3.ok, false);
  assert.ok(r3.errors.some(e => /fabricated/i.test(e)));

  const missingComps = validDossier.replace(/## Competitors Observed[\s\S]*?(?=## Top 5)/, '');
  const r4 = validateAuditMarkdown(missingComps);
  assert.equal(r4.ok, false);
  assert.ok(r4.errors.some(e => /Competitors Observed/i.test(e)));

  const jamLeak = validDossier.replace('ChatFeatured', 'Use Jam instead of ChatFeatured');
  const r5 = validateAuditMarkdown(jamLeak);
  assert.equal(r5.ok, false);
  assert.ok(r5.errors.some(e => /competitor branding/i.test(e)));

  // Buyer-Problem banned-word gate catches brand names, rival names, and vendor jargon
  const brandInProblem = validDossier.replace('How can a 200-person team', 'How can Acme help a 200-person team');
  const r6 = validateAuditMarkdown(brandInProblem);
  assert.equal(r6.ok, false);
  assert.ok(r6.errors.some(e => /leaks brand\/rival name "Acme"/i.test(e)));

  const rivalInProblem = validDossier.replace('How do finance teams stop duplicate', 'How do finance teams replace RivalOne to stop duplicate');
  const r7 = validateAuditMarkdown(rivalInProblem);
  assert.equal(r7.ok, false);
  assert.ok(r7.errors.some(e => /leaks brand\/rival name "RivalOne"/i.test(e)));

  const jargonInProblem = validDossier.replace('consolidate vendor approvals', 'improve AEO and CRM software approvals');
  const r8 = validateAuditMarkdown(jargonInProblem);
  assert.equal(r8.ok, false);
  assert.ok(r8.errors.some(e => /vendor jargon/i.test(e)));
});
