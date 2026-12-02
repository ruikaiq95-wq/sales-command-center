# Implementation plan

The baseline is the 1.2.0 archive, byte-matched against the Desktop checkout. It is a source distribution without project Git metadata or a personal database. Development uses an isolated extraction. All 21 baseline tests passed with Node 24.22.3 on macOS.

1. Extend the existing local HTTP server with a bounded public-site reader, an identity gate and explicit confirmation. Require evidence of both name and activity before research. Recheck the approved identity against the returned brief.
2. Keep the Codex adapter, instrument its JSONL events, preserve partial usage and expose opt-in Deep research. Keep minimal run records separate from the notes store and reuse saved records before any provider call.
3. Keep schema version one and six sections. Validate optional identity, independent channels, prompt maps, website checks and research metadata. Derive the three views locally. Keep example data separate from collected measurements.
4. Test the full flow with injected site and research providers, source validation, persistence, responsive Chrome, keyboard and print. Package source and verify the extracted release. Live usage and Windows verification are separate owner checks.

Risks include untrusted URLs, same-name companies, partial telemetry, and accidentally representing inferred channels or proposed prompts as observations. Use pinned public connections, fail closed on ambiguous identity, explicit unknown values and visible evidence labels. No migration is required to read a v1.2 store.
