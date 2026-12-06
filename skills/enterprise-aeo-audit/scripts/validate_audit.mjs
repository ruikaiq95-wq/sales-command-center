#!/usr/bin/env node
// Mechanically enforces enterprise-aeo-audit dossier structure, guardrails,
// and formatting rules so SKILL.md prose stays minimal and verified in code.

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function sectionBody(md, headingPattern) {
  const m = md.match(new RegExp(`(?:^|\\n)##\\s+(?:\\d+\\.\\s*)?(?:${headingPattern})[^\\n]*\\n([\\s\\S]*?)(?=\\n##\\s|$)`, 'i'));
  return m?.[1] ? m[1].trim() : '';
}

export function validateAuditMarkdown(md) {
  const errors = [];
  const text = String(md || '').trim();
  if (text.length < 400) errors.push('Dossier is too short (< 400 chars).');
  if (text.length > 14000) errors.push(`Dossier exceeds length ceiling (${text.length} > 14000 chars).`);

  // 1. Required sections
  const verdict = sectionBody(text, 'Executive Verdict');
  const scorecard = sectionBody(text, 'Audit Scorecard');
  const competitors = sectionBody(text, 'Competitors Observed|Observed Competitors|Live Competitors');
  const tracks = sectionBody(text, 'Top \\d+ Ranked Pre-Call Talk Tracks|Ranked Pre-Call Talk Tracks');
  const prompts = sectionBody(text, 'Demo Prompt Pack|Buyer-Words vs\\. Category-Words Demo Prompt Pack');
  const loop = sectionBody(text, 'How ChatFeatured Closes the Loop');
  const scope = sectionBody(text, 'Scope & Limits');

  if (!verdict) errors.push('Missing "## Executive Verdict" section.');
  if (!scorecard) errors.push('Missing "## Audit Scorecard" section.');
  if (!competitors) errors.push('Missing "## Competitors Observed" section.');
  if (!tracks) errors.push('Missing "## Top 5 Ranked Pre-Call Talk Tracks" section.');
  if (!prompts) errors.push('Missing "## Demo Prompt Pack" section.');
  if (!loop) errors.push('Missing "## How ChatFeatured Closes the Loop" section.');
  if (!scope) errors.push('Missing "## Scope & Limits" section.');

  // 2. Executive Verdict length & jargon gate
  if (verdict) {
    const cleanVerdict = verdict.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
    if (cleanVerdict.length > 290) errors.push(`Executive Verdict too long (${cleanVerdict.length} > 290 visible chars).`);
    const jargon = cleanVerdict.match(/\b(?:JSON-LD|FAQPage|Organization schema|UCP|canonical tag|HTTP \d{3})\b/i);
    if (jargon) errors.push(`Executive Verdict contains technical jargon ("${jargon[0]}") — keep jargon inside Audit Scorecard.`);
  }

  // 3. Audit Scorecard pillars & inline outcomes
  if (scorecard) {
    for (const pillar of ['Technical & Crawlability', 'Branded Accuracy & Entity', 'Off-Site Authority & Social']) {
      if (!new RegExp(pillar.replace('&', '(?:&|&amp;)'), 'i').test(scorecard)) {
        errors.push(`Audit Scorecard missing pillar "${pillar}".`);
      }
    }
    const helpsCount = (scorecard.match(/Why it helps:/gi) || []).length;
    const fixCount = (scorecard.match(/Why fix:/gi) || []).length;
    if (helpsCount < 3) errors.push(`Audit Scorecard needs inline "Why it helps:" in all 3 rows (found ${helpsCount}).`);
    if (fixCount < 3) errors.push(`Audit Scorecard needs inline "Why fix:" in all 3 rows (found ${fixCount}).`);
  }

  // 4. Competitors Observed count (3-5 bullets with bold names)
  if (competitors) {
    const compRows = [...competitors.matchAll(/^\s*(?:[-*]|\d+\.)\s+\*\*[^*]{2,80}\*\*/gm)];
    if (compRows.length < 2) errors.push(`Competitors Observed needs at least 2 bold rival bullets (found ${compRows.length}).`);
  }

  // 5. Ranked Pre-Call Talk Tracks (5 items + AE questions)
  if (tracks) {
    const trackRows = [...tracks.matchAll(/^\s*\d+\.\s+\*\*[^*]+\*\*/gm)];
    const questions = [...tracks.matchAll(/\*\*AE question:\*\*/gi)];
    if (trackRows.length < 3) errors.push(`Talk Tracks needs at least 3 numbered bold hooks (found ${trackRows.length}).`);
    if (questions.length < trackRows.length) errors.push(`Each Talk Track needs an "**AE question:**" line (${questions.length}/${trackRows.length}).`);
  }

  // 6. Demo Prompt Pack count + Buyer-Problem banned-word gate
  if (prompts) {
    const promptLines = [...prompts.matchAll(/^\s*(?:[-*]|\d+\.)\s+.{18,}$/gm)];
    if (promptLines.length < 6) errors.push(`Demo Prompt Pack needs 6-8 prompts (found ${promptLines.length}).`);
    if (!/branded/i.test(prompts)) errors.push('Demo Prompt Pack must separate Branded Accuracy checks from unbranded discovery prompts.');

    const titleBrand = text.match(/^#\s+(?:Enterprise AEO Deep Audit:\s*)?([^\n(|—–-]{2,50})/m)?.[1]?.trim() || '';
    const compNames = [...(competitors || '').matchAll(/^\s*(?:[-*]|\d+\.)\s+\*\*([^*]{2,60})\*\*/gm)]
      .map(m => m[1].replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[:\s—–-]+$/, '').trim())
      .filter(n => n.length >= 3);
    const bannedTerms = [titleBrand, ...compNames].filter(n => n.length >= 3);
    const jargonRe = /\b(?:AEO|SEO|CRM software|ERP platform|B2B SaaS software|AI search optimization)\b/i;

    let inProblem = false;
    for (const raw of prompts.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      if (/^(?:#{2,4}|\*\*)/.test(line)) {
        if (/problem|buyer-words/i.test(line)) inProblem = true;
        else if (/comparison|late-stage|branded|accuracy/i.test(line)) inProblem = false;
        continue;
      }
      if (!inProblem) continue;
      const pm = line.match(/^(?:[-*]|\d+\.)\s+(.{18,})$/);
      if (!pm) continue;
      const q = pm[1];
      for (const term of bannedTerms) {
        const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (re.test(q)) {
          errors.push(`Buyer-Problem prompt leaks brand/rival name "${term}": ${q.slice(0, 80)}`);
          break;
        }
      }
      const j = q.match(jargonRe);
      if (j) errors.push(`Buyer-Problem prompt contains vendor jargon ("${j[0]}"): ${q.slice(0, 80)}`);
    }
  }

  // 7. Guardrails: no bare URL walls, no competitor tool promotion, no fabricated visibility %
  const withoutLinks = text
    .replace(/\[[^\]]+\]\(https?:\/\/[^)\s]+\)/g, '')
    .replace(/`[^`]+`/g, '');
  const bareUrls = withoutLinks.match(/https?:\/\/[^\s)>"']+/gi) || [];
  if (bareUrls.length) errors.push(`Found ${bareUrls.length} bare URL(s) outside markdown links (e.g. ${bareUrls[0]}). Wrap in [Label](url).`);

  if (/\b(?:spreadjam|wespreadjam|jam\.com|use jam|try jam)\b/i.test(text)) {
    errors.push('Found prohibited competitor branding ("Jam") in dossier output.');
  }

  if (/\b\d{1,3}%\s+(?:share of voice|AI visibility|citation share|visibility score)\b/i.test(text)) {
    errors.push('Detected fabricated AI visibility or share-of-voice percentage.');
  }

  return { ok: errors.length === 0, errors };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const file = process.argv[2];
  if (!file) { console.error('Usage: node validate_audit.mjs <path/to/deep-audit.md>'); process.exit(2); }
  const md = await readFile(resolve(file), 'utf8');
  const res = validateAuditMarkdown(md);
  if (res.ok) {
    console.log('OK: deep-audit.md passed all mechanical checks.');
  } else {
    console.error('FAILED deep-audit.md checks:');
    for (const e of res.errors) console.error(' - ' + e);
    process.exit(1);
  }
}
