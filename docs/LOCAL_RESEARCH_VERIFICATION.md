# Local research verification for 1.4.0

## What ran

The build started from the available 1.3.1 source on Ashwin’s Mac. The original suite contained 45 tests. The handoff described two later Windows changes. Their behavior was reproduced in a separate working copy, and the suite passed all 47 tests before local-first development. Racle’s exact patched Windows files were unavailable for a file-by-file comparison. His original installation and private library were outside this build.

| Check | Result |
|---|---|
| Application tests | 55 passing. Includes identity punctuation, German audio terms, citation inheritance and strict evidence validation. |
| Empty-library cold start | Official HTML fixtures produced six-section briefs in rules mode with no usable Codex provider. The provider spy recorded zero calls. Retail, B2B services, hybrid equipment and German examples each exercised the collector. |
| Model boundary | A simulated Ollama service exercised readiness, local weights verification, structured synthesis, passages, source IDs, five questions, a channel-specific angle and metrics. Invalid responses, unsupported claims, missing models and timeouts retained the rules brief. |
| Scoped enrichment | Zero calls at disclosure, one after explicit authorization. Mocked CLI output was independently rechecked against an official competitor fixture. Local URL comparison, invalid evidence, quota exhaustion, cancellation before and during a run, notes and version preservation were exercised. No paid live Codex research was used. |
| Chrome walkthrough | Checked 1440, 1024, 768 and 375 pixel widths, report and channel switching, copy, PDF printing, notes, bookmarks, export/import, readiness, identity correction, saved account reuse, disclosure and cancellation. |

## Public-site evaluation

On November 25, 2026, the app read each official site and supplied the same evidence to both requested modes. Node v24.22.1 ran on macOS. Ollama was unavailable on that machine, so **both modes produced rules briefs**. Each brief contained five discovery questions. Collection timings below are from one run and include identity checks.

| Official site | Pages | Collection | Findings and review notes |
|---|---:|---:|---|
| [Alo Yoga](https://www.aloyoga.com/) | 6 | 2.04 s | Found women’s and men’s shopping evidence and a B2C channel. Multiple families surfaced, including tops, leggings, sports bras, shoes and outerwear. Broad and narrow labels can overlap, such as jackets and jackets & coats. |
| [T+A](https://www.ta-hifi.de/) | 6 | 9.81 s | Recognized the T+A name and German catalogue. Systems, loudspeakers, headphones and accessories appeared alongside product names. Some headings combine multiple models. The captured pages left both paying channels open. An earlier attempt also encountered an unreadable access-rules redirect. |
| [Vitsœ](https://www.vitsoe.com/gb) | 6 | 2.90 s | Identified the 606 shelving system, 620 chair programme, 621 table and chair service. The available excerpts did not establish either paying channel. |

A human reviewer would still need to consolidate some catalogue labels, confirm unresolved buyers and check any named alternative before using it on a call. No timed human edit session was performed. The release did not measure local-model speed, memory use, editing time or output quality on Racle’s RTX 4090. No product-visibility or revenue outcomes were measured.

## Repeat on the Windows machine

1. Follow the [one-time model setup](../README.md) and look for **Local AI ready**. Close GPU-heavy applications if you want a comparable run.
2. Double-click **Benchmark Local Research.cmd**. The benchmark handles one company at a time. It records the installed model digest, configuration, source register, actual method, questions, sections and channel evidence for each version. **Local AI → ollama** identifies an actual model result. **Local AI → rules** records the fallback reason.
3. For a real model run, inspect local input/output tokens, total generation duration, loaded model bytes and VRAM bytes when reported by Ollama. Estimated CPU/GPU placement uses those memory figures. These are model allocations at sampling time. Whole-system peak memory, precise per-layer placement and GPU utilization require additional measurement. [Ollama running-model fields](https://docs.ollama.com/api/ps)
4. Review each pair against the attached excerpts. Check the company, three major families if supported, who pays, citation accuracy and which discovery questions an AE would actually ask. Time your edits separately for each version. Record minutes and a one-sentence reason for each factual correction in a private copy of the benchmark. An empty measurement means unmeasured.
5. Share the dated benchmark JSON and the Ollama application version with Ashwin if requesting tuning. The benchmark does not open the saved library. It reads public websites; run it with public prospect URLs.

For different companies, run `node scripts/evaluate-local.mjs --report https://company.example.com` with up to four official URLs. The JSON is saved to the working directory. Each run uses fresh webpages. Compare versions within the same file to keep the input evidence constant.

## Implementation boundaries

- The reader checks robots rules, public DNS addresses and redirects. After checking identity it can read up to five additional same-origin pages, within time, request and response-size limits. Blocked and uncertain identities lead to a correction decision. Catalogue coverage depends on the retrieved HTML.
- The model adapter connects directly to **127.0.0.1:11434**. It checks the exact tag, weight digest, size, GGUF metadata and remote indicators before chat. The initial configuration uses **qwen3.5:9b**, an 8192-token context, 1600-token output cap, temperature 0.2, thinking disabled and schema-constrained responses. It passes bounded official excerpts, company activity and confirmed channels. The server validates returned source IDs, offering quotes and channel scope. Hypotheses and discovery questions still require human judgment. [Structured chat API](https://docs.ollama.com/api/chat)
- Optional competitor discovery uses a separate explicit task with up to two candidates. A candidate needs its own accessible official page supporting the selected category and purchasing channel. The verifier currently requires the category wording to appear on that page. This can miss legitimate alternatives that use synonyms. No external search subscription was configured.
- Executing AEO prompts, CRM access, meeting integrations and offline evidence packs remain outside this version. The app retains proposed prompts and the historical import format.
