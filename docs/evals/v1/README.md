# Agent Harness Evals specification 1.0.0

**Status** Accepted design · Phase 15 · 2026-12-27

**Historical reference** [Harness v1.1.0](https://github.com/xfrr/agent-harness/releases/tag/v1.1.0) at `2cb2aa7643126b0db2f35e1204f5fa38742dca8b`

The system must answer three questions. Does the harness deliver the intended
rules? Does the agent act on them? Does the change improve outcomes enough to
justify its cost? Report these answers independently.

This specification is versioned separately from the CLI, configuration schema
and datasets. It defines future behavior. Phase 15 changes documentation only.
The proposed `harness eval` commands, contracts, scheduled jobs and thresholds
are implementation targets. No paid calls, subscription usage, policy changes
or promotion of new release gates are authorized by adoption of this document.

## Decision index

Each range refers to the accepted questions from one design round. The linked
documents form one normative specification. The [framework study](../frameworks.md)
is informative. [ADR 0002](../../adr/0002-evaluation-boundaries.md) records the
runtime and dependency decision.

| Round | Decision record | Where to implement |
| --- | --- | --- |
| 1 · Quality | 1–3 dimensions, scoring and calibration, 4 references, 5 efficiency, 6 agent isolation, 7 unknowns | [Quality](quality.md) and [release policy](operations.md) |
| 2 · Method | 1–3 evaluation types, graders and judges, 4–5 sampling and statistics, 6–9 realism, conversations, splits and languages | [Coverage](coverage.md) and [measurement](quality.md) |
| 3 · Architecture | 1–8 ownership, format, layout, execution, isolation, models, storage and CLI, 9–11 scheduling, costs and reports, 12 interoperability | [Contracts](contracts.md), [operations](operations.md) and [ADR](../../adr/0002-evaluation-boundaries.md) |
| 4 · Coverage | 1–5 obligations, severity, traceability, maturity and interactions, 6–8 families, fixtures and mutations, 9–12 evolution, lint, incidents and ablation | [Coverage](coverage.md) |
| 5 · Rubrics | 1–10 reusable rubrics and dimensions, 11 transformations, 12 caps and gates, 13 calibration | [Quality](quality.md) and [robustness](coverage.md#robustness-and-contribution) |
| 6 · Governance | 1–4 schedules, limits, authorization and coverage, 5–7 instability, decisions and waivers, 8–9 baselines and models, 10–13 retention, integrity, feedback and activation | [Operations](operations.md), [coverage targets](coverage.md#coverage-targets) and [comparisons](quality.md#comparisons-and-sampling) |

### Accepted choices

Question numbers restart in each round. The crosswalk preserves the selected
options for audit. The linked prose above defines their operational meaning.
Where an option permits more than one implementation, the specification marks
the initial choice for later validation.

| Round | Questions and selections | Count |
| --- | --- | ---: |
| 1 | 1 A · 2 C · 3 B · 4 A+B+C+D · 5 B · 6–7 C | 7 |
| 2 | 1 A · 2–5 C · 6 D · 7–9 C | 9 |
| 3 | 1–8 C · 9 B · 10–12 C | 12 |
| 4 | 1 B · 2 C · 3 B · 4–5 C · 6 A · 7–12 C | 12 |
| 5 | 1–13 C | 13 |
| 6 | 1–2 B · 3–13 C | 13 |

## What exists today

At the starting revision the [CI workflow](../../../.github/workflows/ci.yml)
validates rules, runs 111 tests, checks shared files, budgets, distribution and
standalone installation. The existing [13 scenarios](../../../evaluations/scenarios.mjs)
yield **195 modeled combinations** across five adapters and three distribution
modes. This is structural evidence. The [historical Codex sample](../../../evaluations/distribution.md)
contains four earlier observations and cannot establish a v1.1.0 behavioral baseline.

Retain the [composition cases](../../../evaluations/README.md), 27 current
[budget checks](../../../evaluations/budgets.yaml), [distribution contract](../../../evaluations/contract.mjs)
and [1% modeled token tolerance](../../../evaluations/context-baseline.json).
Import legacy observations only against their matching suite digest. An adapter
must preserve the meaning of legacy exit codes. New statistical thresholds never
relax existing deterministic gates. Re-run the frozen release with the new
evaluators before claiming historical behavioral coverage.

## Versioning and change control

- Major changes break evidence interpretation, compatibility or decision
  semantics. Minor versions add compatible fields or capabilities. Patches
  clarify existing behavior. Preserve old majors and link successors.
- Pin the specification, scenario, fixture, rubric, grader, schema, suite,
  policy, evaluator and baseline revisions independently. Record content
  digests. Never reinterpret an old verdict silently after a change.
- Use explicit migrations and retain original evidence. Reject incompatible
  major versions. A missing required schema prevents a release decision.
- Text marked **initial** or **proposed** describes calibration settings or
  implementation choices still requiring validation. Confirmed critical
  failures and current CI gates take effect independently of calibration.
- Later machine-readable policies must agree with these decisions. Review
  policy changes separately from candidates they would allow to pass.

## Delivery plan

Every phase includes tests proportional to risk, English documentation,
compatibility checks and a separate commit. Keep a working offline path from
phase 17 onward. A later phase may consume an earlier contract through a fixture
before a live implementation is available.

| Phase | Deliverable | Exit evidence |
| --- | --- | --- |
| 15 | Research, ADR and versioned specification | All six rounds traceable, evidence gaps and baseline recorded |
| 16 | Rule inventory, severity and coverage map | Account for every source, name uncovered rules and freeze initial debt |
| 17 | Optional engine, schemas, suites and CLI | Validate, select and run a minimal offline case, reject invalid inputs |
| 18 | Deterministic, file, execution and trace graders | Known good, bad and incomplete observations produce distinct results |
| 19 | Public scenario catalog | All families represented, critical obligations and gaps reported |
| 20 | Fixtures and isolation | Demonstrate reset, denied access, timeouts and cleanup at each supported level |
| 21 | Five native client adapters and API boundary | Capability matrix and matched trials where authorized, explicit unknowns elsewhere |
| 22 | Semantic judging and human review | Versioned rubrics, blind controls and measured calibration |
| 23 | Statistics and references | Reproduce paired comparisons, uncertainty and model transitions |
| 24 | Memory and continuity | Verify user, project, worktree, session and agent boundaries |
| 25 | Mutations and transformations | Detect seeded failures and report surviving mutants and false alarms |
| 26 | Cost, efficiency and ablation | Separate model usage from estimates and report marginal utility |
| 27 | History and reports | Same decision in CLI, JSON, Markdown and offline HTML |
| 28 | CI and publication | Shadow decisions, protected inputs and release integration tested without secrets on forks |
| 29 | Integrated calibration | Re-run v1.1.0 where comparable, audit thresholds and promote qualified gates |

## Revision history

| Version | Change |
| --- | --- |
| 1.0.0 | Initial design covering 66 decisions from six rounds. |
