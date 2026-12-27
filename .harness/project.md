---
version: 1
rules:
  harness.sources: { scope: artifacts, strategy: merge }
  harness.architecture: { scope: engineering, strategy: merge }
  harness.validation: { scope: verification, strategy: merge }
---
# Agent Harness

## harness.sources

Write Markdown in English. Edit rule sources in core/, profiles/ or .harness/project.md.
Regenerate shared blocks with `./cli/harness.mjs sync --project .` after source changes.
Keep local preferences, memory and private traces out of shared artifacts.

## harness.architecture

Use Node.js 22+ and ES modules. Keep rule resolution in cli/engine.mjs and native
destinations in adapters/. Follow docs/front-matter.md and docs/composition.md.

## harness.validation

Run `npm run validate`, `./cli/harness.mjs eval lint`, `npm test` and
`./cli/harness.mjs check --project .`.
Use temporary projects, isolated home directories and synthetic preferences for
adapter tests. Never use real user configuration as test fixtures.
