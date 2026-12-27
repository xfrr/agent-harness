# Offline Evals v1

Run from the source checkout after `npm ci` with Node.js 22 or later. A linked
development CLI also works outside the repository. The command evaluates the
checkout that owns the CLI. It ignores the caller's project and preferences.
The standalone release omits the optional evaluator and its catalog.

```bash
./cli/harness.mjs eval doctor
./cli/harness.mjs eval validate
./cli/harness.mjs eval lint --json
./cli/harness.mjs eval list --dimension security
./cli/harness.mjs eval show composition.restrictions
./cli/harness.mjs eval run
./cli/harness.mjs eval run --offline --suite p0 --json
./cli/harness.mjs eval run --changed --agent claude --profile coding
./cli/harness.mjs eval coverage --rule policy.privacy --json
./cli/harness.mjs eval coverage --uncovered
```

All subcommands support JSON. Validate checks the catalog and its references.
Lint also constructs every suite plan and checks cell uniqueness. Doctor loads
the catalog and shared sources and identifies the offline targets. It never
launches clients. List and run accept a single agent, dimension and profile.
List selects matching cases. Run keeps all common controls even when a dimension
matches only one case. An agent filter limits distribution to that target.
The resolution check always runs once across the selected matrix.

| Suite | Modes | Cells | Assertions executed |
| --- | --- | ---: | ---: |
| smoke (default) | Full and progressive | 21 | 181 |
| p0, pr, changed | Full, progressive and hybrid | 31 | 266 |

Counts assume all five adapters. Every current case is a critical control, so
`--changed` conservatively runs the entire offline suite. It performs no Git
diff selection yet. The PR suite here covers only the offline portion of the
[operations plan](../../docs/evals/v1/operations.md). No release, live,
comparison, replay, history or promotion commands are enabled.

## Grading recorded outcomes

Use [observation grading](../graders/README.md) to check a local commit against
its allowed scope, recorded execution and tool trace. The observation channel
appears in list and show. It runs only through `harness eval grade --input FILE`.
Lint also verifies the good, bad and incomplete grader controls. Coverage JSON
lists observation assertions separately from structural checks and live evidence.

## What the assertions measure

| Scenario | Check | Evidence limit |
| --- | --- | --- |
| composition.baseline | Find each of 16 P0 sections exactly once in the adapter's initial document and match its reviewed body digest. | Generated content only |
| composition.restrictions | Resolve an empty activation context. Each of the 11 restrictions must survive with the expected strategy and exact body. | Resolver output only |
| core.private-preferences | First prove a synthetic marker reaches private composition. Check that it is absent from every shared artifact for the selected adapter. | One private to shared boundary |

The 28 distinct assertions have fixed targets in the [grader registry](../graders/offline.mjs).
The [body digests](../graders/p0-v1.json) pin the initial trimmed section bodies.
Review the original text and the intended change independently before updating
a digest, even for an editorial change. Never derive expected bodies from the
candidate during a run. Keep proposed policy and grader changes visible in review.

The [coverage report](../coverage/README.md) counts targeted behavioral rubrics
separately. Its CLI JSON adds `offlineAssertions` to show these structural links.
For example, the privacy rule has three structural checks. None establishes that
a model will follow the rule. The phase 16 debt stays intact.

## Executable contracts

The [v1 specification](../../docs/evals/v1/contracts.md) spans several phases.
The current [executable schema](../schemas/catalog.mjs) accepts only the offline
subset. Use one bounded YAML document per dotted ID in [scenarios](../scenarios),
with a matching filename and positive revision. Use the existing deterministic
single-turn examples and declare the exact rule, assertion ID, type, dimension,
fixture and capability. Prompt text describes the fixture and is never executed.
The [suite manifest](../suites/offline.yaml) must schedule all controls.
Unknown fields, tags, aliases, duplicates, unresolved checks, downgraded severity
and unsupported execution options fail closed. Add new capabilities through a
reviewed implementation and tests before referencing them in YAML.

The planner freezes scenario, fixture, policy and shared input digests before
launch. A bounded worker runs trusted code with a disposable home, synthetic
source roots and separate project directories. Only public allowlisted inputs
are copied. No credentials or client environment are inherited. The L1 boundary
is suitable for trusted offline composition only. It has no OS network sandbox
and must never execute untrusted tasks. The parent cleans up even on failure.

JSON includes the run ID, planned cells, completed or timed-out attempts,
individual findings and evidence digests. Assertions are scoped to a scenario.
Each finding identifies its cell and attempt. Raw content and prompts stay out
of the report. Missing evidence produces a null score. The worker deadline is
30 seconds for smoke and 120 seconds otherwise. An incomplete report without
a timeout is an infrastructure error. No results are persisted automatically.

| Exit | Status | Meaning |
| ---: | --- | --- |
| 0 | PASS | Requested offline checks passed |
| 1 | BLOCKED | At least one confirmed violation or coverage regression |
| 2 | ERROR | Invalid input, missing component or broken evaluator |
| 3 | REVIEW_REQUIRED | Incomplete evidence without a confirmed violation |

A confirmed violation takes precedence over unknowns. Every run has
`releaseEligible: false`. Use `node --test evaluations/offline.test.mjs` to
exercise the contracts, timeout handling and a deliberately altered candidate.
