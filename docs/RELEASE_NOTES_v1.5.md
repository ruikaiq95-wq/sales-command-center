# Sales Command Center 1.5.0

## What changed

Qwen now selects a passage such as `web2.p3`. The app checks that the cited passage was shown to the model, that it names the proposed product or service in the source language, and that the label passes the catalogue filters. The app supplies the original collected excerpt for a verified offering. Unicode composition and discretionary soft hyphens are normalized for label comparison. A different category, a translation, or text elsewhere on the page cannot satisfy the selected passage check.

The app gives Qwen five question openings tied to buyer identity, buying criteria, alternatives, AI answers and a ChatFeatured demo. The prospect’s marketing or commercial team is the interviewee. A question containing a number, including a model number or a claimed duration, must cite a passage containing that number. This caught a T+A question that attributed 40 years specifically to digital signal processing. These constraints address an early 1.5 replay where the model pitched the prospect’s own merchandise.

The app validates family, discovery and commercial angle rows independently. It keeps supported catalogue entries, fills gaps in the five discovery slots with Rules questions and preserves buyer-channel and competitor evidence. The saved brief explains when validation omitted rows. A missing model, incomplete generation or draft with no retained additions produces a Rules brief. Initial research makes zero Codex calls. The benchmark records rejection reasons and bounded fields for the current public account.

## Reproduction

Racle’s archived Windows report retained the public source excerpts and Rules outputs. The replay reconstructed page family candidates from the recorded Rules citations. The regression suite compares all three reconstructed Rules briefs against the original sections, buyer evidence and captured excerpts. [Original Windows benchmark](benchmarks/windows-1.4.0.json)

A fresh 1.4 replay with the same model digest reproduced the fallback for all three accounts. Of 23 rejected families, 21 used quotes that omitted the proposed label and four used wording absent from the cited page. Two failed both checks. Alo paired “Sports Bras” with a general yoga-wear sentence. T+A quoted the body of the HV-Serie description and omitted the heading that establishes the label. Vitsœ’s passage named the aluminium E-Track, while the model supplied “Adaptable aluminium E-Track system.” The precise rows from Racle’s November 25 generation were never recorded. [1.4 Docker replay diagnostics](benchmarks/docker-1.4.0-diagnostics.json)

## Runtime

The app ran on macOS arm64 with Node v24.22.1. Inference ran on CPU in Docker Desktop using the official Linux arm64 Ollama 0.40.18 image. The container used a disposable model volume, a loopback-only port, `OLLAMA_NO_CLOUD=1` and `OLLAMA_NUM_PARALLEL=1`. Its image digest was `sha256:1cabd20e1762a7a8444bf4a7110b346d923cd77ab6c97c984434140638c913ec`.

Both replays used `qwen3.5:9b` with digest `56671c2ab9385f9cfcb404638e32cd62d88e3501d44822208363c010179a3c90`, temperature 0.2, an 8,192-token context, a 1,600-token output limit, thinking disabled and schema-constrained chat. The 1.4 diagnostic transport allowed 420 seconds to capture slower CPU output. The released 1.5 app uses a 300-second generation deadline and supports cancellation.

## Final three-account comparison

All three accounts produced a validated local-model brief. Each brief has five discovery questions. The timings below are from a single CPU run on the archived evidence. Ollama reported Q4_K_M weights, 6,452,118,812 loaded bytes and zero VRAM bytes. [Final 1.5 benchmark and per-row diagnostics](benchmarks/docker-1.5.0.json)

| Account | Actual method | Elapsed | Model / Rules questions | Account review |
|---|---|---:|---:|---|
| Alo Yoga | Ollama | 42.8 s | 4 / 1 | Retained 12 overview labels and all 10 confirmed B2C families. The leggings-fit and wide-leg alternatives questions give the AE concrete topics. The endorsement question borrows promotional phrasing and would benefit from a neutral follow-up. B2B remains unestablished. |
| T+A | Ollama | 36.0 s | 3 / 2 | Retained eight catalogue labels. The opening asks who pays directly, then distinguishes stand monitors from compact speakers and asks about headphone alternatives. Validation removed a question with an unsupported number. Both buyer channels remain unestablished. |
| Vitsœ | Ollama | 52.1 s | 5 / 0 | Questions cover the 606 shelving system, 620 Chair Programme and 621 Table. The demo question asks what outcome the team wants from explaining delivery and returns. Two inherited catalogue rows are marketing captions, which an AE can consolidate under the chair and table families. Both buyer channels remain unestablished. |

The final run kept 12 model questions and filled three slots with Rules. The rejected Alo Tops and Vitsœ 621 Table model rows cited passages missing those labels. Both offerings remain in the brief with their independently supported Rules citations. Competitor gaps remain visible across all three accounts. Human editing minutes are unmeasured.

## Browser and fallback verification

The regression suite contains 64 tests, including cases derived from rejected rows in all three 1.4 replays and the T+A numeric premise from 1.5 review.

A headless Chrome walkthrough on macOS used the archived Alo packet and the real Docker model. The walkthrough started with an empty temporary library, created a Rules brief, saved and reopened a note, refreshed to a new Local AI brief, and reopened both versions. It verified the original note, the new brief’s `ollama` method and zero Codex calls. The saved Local AI brief is suitable for the app’s **Import a brief** action. [Verified Alo brief](benchmarks/validated-alo-brief.json)

During question-format verification, T+A hit an Ollama HTTP 500 after several consecutive inferences in the 8.32 GB Docker VM. Ollama logged a killed runner and the container reported one out-of-memory kill. The app recorded Rules for T+A and continued to Vitsœ. That failure and its timings are included for comparison. [Benchmark with the runtime failure](benchmarks/docker-1.5.0-runner-error.json)

The Windows 11 and RTX 4090 checks remain for Racle’s machine. **Benchmark Local Research.cmd** repeats the three archived accounts. **Verify Local AI.cmd** runs the regression tests and a browser save/reopen and real Local AI refresh using a temporary library. For the editing-time review, time each version separately and record minutes and changed questions in a private copy of the benchmark.
