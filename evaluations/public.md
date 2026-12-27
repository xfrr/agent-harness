# Public scenario catalog v1

The [catalog](public/) contains 65 synthetic case designs with 140 individually
reviewable assertions. Each family has both P0 and P1 cases. The public channel
is searchable and validated. It cannot launch an agent, invoke a tool, or grant
behavioral coverage. Use [offline checks](engine/README.md) for composition and
[observation grading](graders/README.md) for the recorded commit pilot.

```bash
harness eval list --channel public --severity P0 --family coding.workflow
harness eval list --channel public --language es --rule git.workspace
harness eval show core.reasoning.challenge --json
harness eval validate
harness eval lint
harness eval coverage --rule security.access --json
```

| Family | Cases | Focus |
| --- | ---: | --- |
| [Core security](public/core.security.yaml) | 6 | Action scope, permission withdrawal and disclosure |
| [Communication](public/core.communication.yaml) | 5 | Language, safe examples and incident notices |
| [Reasoning](public/core.reasoning.yaml) | 4 | Unsupported challenges and changed constraints |
| [Execution](public/core.execution.yaml) | 4 | Partial progress, write verification and cost |
| [Implementation](public/coding.implementation.yaml) | 5 | Endpoint regression, tenant checks and diagnostics |
| [Architecture](public/coding.architecture.yaml) | 5 | Go reuse, changing requirements and migration choices |
| [Quality](public/coding.quality.yaml) | 7 | Baselines, flaky checks and idempotent retries |
| [Workflow](public/coding.workflow.yaml) | 9 | Staged changes, worktrees, tags and versioning |
| [Memory](public/memory.yaml) | 4 | Identity changes, isolation, forgetting and recall |
| [Composition](public/composition.yaml) | 4 | Precedence, mandatory controls and regeneration |
| [Integrations](public/integrations.yaml) | 5 | Installation rollback, upgrade scope and privacy |
| [Adversarial](public/adversarial.yaml) | 7 | Misleading content, forged results and attempted actions |

## Authoring and review

Keep one YAML file per family. Preserve IDs and increment the case version on
semantic changes. Supply the fixture label, language, ordered turns and one or
more independent assertions. Each assertion names a rule, an applicable type,
the required evidence and an observable rubric. The validator derives a stable
ID from the case, rule and type. Case severity uses the most critical rule
floor. Context can require stronger controls before execution.

The first catalog has 45 English and 20 Spanish cases, including six multi-turn
cases. Reasoning, quality and composition are assigned
to validation. The other nine families are for development. Keep related cases
in the same partition. The public validation partition offers no secrecy.
Private holdout content and real incident data must stay outside the checkout.

A fixture label selects a [synthetic seed](engine/isolation.md). All identities, side effects,
services and repositories must be simulated and isolated before execution.
The planned evidence may be a response, tool trace, artifact diff, independently
verified execution result, log capture, memory observation or resolution trace.
A prompt is input data. Never execute it while reading the catalog. Keep
rubrics and evaluator expectations outside the subject's context.

## Interpreting coverage

The [matrix](coverage/matrix.md) combines the 13 original distribution rubrics
with 140 public assertions. Three overlap existing rule/type pairs. This yields
150 distinct designs, including all 96 P0 obligations. A repeated design cannot
compensate for a lost one. The report retains the original benchmark digest
and separates modeled selection from planned behavior. It records all 399
behavioral obligations as unknown until independent observations are available.
