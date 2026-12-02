# Historical release notes for 1.3.0

Current documentation is in [the 1.3.1 release notes](RELEASE_NOTES_v1.3.1.md).

Released November 24, 2026. Built from the verified 1.2.0 distribution with Node 24.22.3 on macOS. No additional application packages, build pipeline, live model providers or remote design assets were introduced.

## What's new

The app checks identity and activity before full research, offers reuse by approved host, and records actual CLI usage fields when reported. Quick and Deep share the same validated research contract. Pending, cancelled, failed and imported work stay distinguishable. An explicitly approved alternative is kept alongside the submitted domain.

Call Prep and the new AEO Opportunity Report separate organizational purchases from consumer orders. Both use the supplied 45 findings from 20 studies. Proposed questions, commercial hypotheses, technical checks and manually recorded AI responses have separate evidence labels. Reports can be revisited and printed offline. Manual entries support edit/delete and scoped counts with separate known-value denominators.

## Files and compatibility

- **lib/public-web.mjs**, **identity.mjs**, **jobs.mjs**, **telemetry.mjs** implement bounded site access, identity confirmation, job lifecycle, reuse and usage.
- **lib/metadata.mjs**, **opportunity-report.mjs**, **observations.mjs** validate additive v1 metadata, derive channels and prompt maps, and group reviewed observations.
- **public/report-view.js** and **observation-view.js** extend the existing browser application. The original server, brief, research, store and frontend entry points were updated. The Windows launcher is preserved.
- **knowledge/chatfeatured-product-knowledge.json** contains dated publisher statements. The original market catalogue is byte-identical to v1.2.
- **examples/hybrid-equipment.json**, **examples/palletry-mismatch.json** and **test/fixtures/palletry-identity-mismatch.json** are synthetic. HubSpot and Lodge remain available offline.
- **test/v13.test.mjs** and **scripts/browser-check.mjs** provide regression and browser checks. The v1.2 HTTP research tests now inject the identity preflight and wait for asynchronous persistence. The remaining original tests retain their coverage.
- The implementation plan, feature status, benchmark protocol and JSON results template are in this directory. The README gives migration, backup and rollback steps.

## Verification

All **21 baseline tests** passed before editing. The v1.3 **37-test** suite covers the existing behavior, DNS pinning, bounded redirects and reads, identity mismatch and confirmation, channel provenance, prompt plans, historical usage, cancel/timeout, offline rendering, study and product evidence, observation denominators, concurrent notes and stale edits.

The Chrome walkthrough exercised HubSpot, Lodge, the hybrid manufacturing example and the Palletry mismatch. It checked the three views at 1440, 1024, 768 and 375 pixels, keyboard focus, visible report text contrast, copy-handler payload, note persistence, reload, import/export, data-entry edits and deletion. The hybrid print test verified both channel sections and generated a PDF. Site and provider spies recorded zero calls while opening or switching the offline reports. The fixture URL flow stopped before full research, requested confirmation and reused its completed result without a second model call. The clipboard test uses an isolated substitute.

To repeat: run **node --test** and **node scripts/browser-check.mjs** from the extracted project. The browser walkthrough uses a temporary local profile, fixture data and a local Chrome executable. Set **SCC_CHROME** for a nonstandard Chrome install. It prints the location of its screenshots and keeps the personal brief library untouched.

## Visual review

The original saved Palletry HTML was unavailable in the working folder. The design uses the written report hierarchy and palette in the spec, and the identity fixture uses its transcription of the five unrelated prompts. No external report scripts, styles or logos are bundled.

The report uses a dark account header, indigo data accents and labeled teal/violet buyer controls. Cards stack on narrow screens. Print carries the identity and measurement labels without relying on color, omits editing controls and includes both supported buyer channels. These screenshots use examples only.

[Before, v1.2 Call Prep](visuals/v1.2-call-prep.png) · [Call Prep](visuals/call-prep.png) · [AEO Opportunity Report](visuals/opportunity-report.png) · [Full Research](visuals/full-research.png) · [Hybrid channels](visuals/hybrid-channels.png) · [Mobile](visuals/mobile-report.png) · [Print preview](visuals/print-preview.png)

## Owner verification

The Windows launcher and an actual signed-in Codex research run were not exercised. On Windows, extract the ZIP, double-click the launcher, open an offline example, save a disposable note and reopen the bookmark. When ready to spend research allowance, submit a known public company URL in Quick, check its identified activity, and inspect the saved brief’s Research details. Try the same URL again and open the saved result. The benchmark protocol separates those real measurements from fixtures. Live token savings, model accuracy and time saved remain **Not measured**.

## Frontend sizes

Uncompressed source bytes served locally, including shared browser modules. Screenshots and local JSON catalogues are excluded.

| Asset | v1.2 | v1.3 |
|---|---:|---:|
| HTML | 4,110 | 5,285 |
| CSS | 9,370 | 17,601 |
| Browser JavaScript | 36,106 | 71,719 |
