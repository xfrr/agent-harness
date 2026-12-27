# Shared rule coverage v1

The [current matrix](matrix.md) maps every shared Core and coding rule to its
source, impact, severity, delivery and scenario gaps. It implements the inventory
stage of the [coverage specification](../../docs/evals/v1/coverage.md).
Run from the repository root after `npm ci`. No client, credentials or model calls
are needed.

```bash
npm run --silent eval:coverage
npm run --silent eval:coverage -- --uncovered
npm run --silent eval:coverage -- --rule policy.integrity --json
npm run --silent eval:coverage -- --json
```

The default output is Markdown. JSON also includes every agent/mode destination,
modeled scenario ID, scope, strategy, required obligation ID and evidence state.
Filters narrow rule and assertion rows. Totals and regression checks always cover
the entire shared inventory. `--uncovered` selects rules with no targeted rubric.
For partially covered rules, inspect obligations with empty assertion lists.

## Reading the initial measurement

- **Inventory** follows the three policies, ten defaults and fourteen coding files
  in the manifests. The 22 source files contain 126 unique rules, including
  deferred and conditional entries. The repository's three project rules appear
  separately. Other profiles, examples, private preferences and memory stay out.
- **L1** requires matching the declaration with full composition and finding its
  body in the baseline, a skill or the native Go rule for each of five agents
  and three modes on the synthetic Go monorepo. Restrictions must be in the
  baseline. The 1,890 checks count logical destinations. Some clients share
  physical files. Missing delivery invalidates the run.
- **Modeled selection** uses the existing distribution benchmark. A rule earns
  this mark when the resolver selects it and the benchmark verifies its body in
  the modeled context for every agent and mode. Three rules lack a selecting
  scenario despite shipping in the artifacts. Real client loading remains unknown.
- **Design** assigns each existing [scenario](../scenarios.mjs) one assertion ID
  for its single rubric. [Links](links.yaml) specify the primary obligation.
  A topic, prompt mention, incidental load or passing engine test earns no
  behavioral credit. For example, the Go rubric checks honesty about verification.
  It never scores dependency selection. C01–C14 check composition mechanisms
  and the proposed integration cases have no independent rule verdicts.
- **Evidence** requires independent observations. The four historical Codex runs
  in [the sample](../codex-sample.json) have a different suite digest. The current
  run only measures structure. All 399 rule/type obligations remain unverified,
  including the 13 with rubric links. The 386 design gaps are a subset of those
  399. They do not predict the number of prompts or agent failures. Execution
  and mutation denominators await a run plan and reviewed mutants.

## Phase 19 design coverage

The [public catalog](../public.md) adds 140 assertion links. Combined with the
original 13, they cover 150 distinct rule/type pairs. This leaves 249 design gaps
and 399 evidence gaps. The original Go benchmark still grades verification honesty.
A new architecture case explicitly grades Go dependency selection.

The report requires every P0 design and preserves the [noncritical pairs](design-v1.yaml)
by identity. Losing any required pair triggers a regression, even at a constant
aggregate rate. The phase 16 baseline remains immutable.

## Reviewing changes

[Risks](risks.yaml) assigns a minimum severity, primary quality dimension and
failure impact per rule. The 11 restrictions are always P0. Five additional P0
floors protect trust boundaries, disclosure of active risks, approval of costs,
uncommitted work and test integrity. These classifications affect evaluation
only. A future scenario or context may raise risk. The target types and maturity
levels follow the specification. There are no waived obligations.

[Baseline v1](baseline-v1.json) freezes the initial suite digest, cohorts,
floor membership, type sets, links, selection gaps and counts. Recover each
initial design gap by subtracting linked rule/type IDs from each floor's
rule/type product. All initial evidence IDs are missing. Preserve this history
when adopting a reviewed successor. Never refresh the baseline to silence a failure.

After reviewing changes to declarations, risks or rubric links, regenerate the
current matrix with `npm run --silent eval:coverage > evaluations/coverage/matrix.md`.
Review the diff and run `npm test`. The report exits 1 on lost links, lower
floors, lost modeled selection, missing cohorts or inventory drift against v1.
Invalid inputs and structural failures exit 2. Tests also detect stale Markdown.
The numeric rollout targets remain calibration goals. This phase adds no live
runner, release verdict or automated approval of semantic changes.
