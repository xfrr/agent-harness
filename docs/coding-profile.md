# Coding profile and migration audit

Edit the rule in its owning Markdown module, then run the checks below.
[profile.yaml](../profiles/coding/profile.yaml) declares all modules in display
order. Each document uses [front matter v1](front-matter.md). All modules belong
to one profile layer. A repeated ID blocks composition regardless of file order.

The harness maps coding to this manifest via composition.profile_manifests.
Profiles without a mapping still use profile.md. A mapped manifest requires
version 1 and a nonempty modules list. Use unique relative Markdown paths with
lowercase letters, digits, underscores and hyphens. Keep files under the profile
directory. Symlinks and missing files are rejected. Consumer projects still select
profile: coding. No consumer configuration changes are required.

Full mode includes every module. This checkout uses [progressive sync](native-loading.md). For session-specific
output, use [activation selectors](activation.md). Marking a module as conditional
does not remove restrictions or explicitly always-active rules inside it.

See [context budgets](context.md) for phase 7 compaction and regression checks.

## Phase 2 audit baseline

All 113 original IDs retain their scopes and composition strategies. Of these,
74 bodies are unchanged, including all eight restrictions. The other 39 were
edited for brevity or consolidation. We kept independent IDs so project overrides,
conflict detection and explanation still work. Explanation paths now identify
the module owning each decision. No private settings are required.

For this repository the shared output fell from 29,818 to 27,852 UTF-8 bytes
per file (6.6%). This measures generated file size, not model token usage.
Automated comparisons covered IDs, metadata and unchanged restrictions. Semantic
equivalence of edited prose was reviewed manually.

## Ownership of overlapping guidance

| Concern | Where to maintain it |
| --- | --- |
| Initial inspection | workflow.intake covers goals and discovery, coding.conventions covers code and git.workspace owns Git checks. |
| Scope and alternatives | coding.alternatives handles approval, refactor.cleanup limits incidental edits and workflow.delivery owns out-of-scope suggestions. |
| Risk and recovery | Core checks.depth and checks.recovery cover general risk and recovery. testing.strategy and testing.regression add coding-specific practices. |
| Test execution | coding.tests targets changed behavior. testing.execution specifies order and breadth. testing.legacy owns characterization before legacy changes. |
| Review and handoff | workflow.review owns correctness review, testing.completion owns acceptance and repository hygiene, docs.updates owns documentation triggers and workflow.delivery owns reporting. |
| External data | security.design owns validation at trust boundaries. style.absence covers guarantees inside them. |
| Diagnostics | errors.propagation owns causes and translation. errors.public owns what clients see. observability.privacy protects logs. |
| Project evolution | architecture.evolution covers transitions, refactor.steps covers incremental work and refactor.rewrite protects replacements. |
| Blockers and learning | Core execution.boundaries covers independent work. workflow.blockers adds diagnosis. workflow.learning defers storage to Core memory policy. |

## Original rule inventory by destination

| Module | Count | Unchanged | Edited |
| --- | ---: | --- | --- |
| [base/principles.md](../profiles/coding/base/principles.md) | 11 | coding.tests, coding.priorities | coding.conventions, coding.principles, coding.extensions, coding.abstraction, coding.duplication, coding.technology, coding.quality, coding.alternatives, coding.complexity |
| [modules/architecture.md](../profiles/coding/modules/architecture.md) | 11 | architecture.style, architecture.organization, architecture.domain, architecture.dependencies, architecture.interfaces, architecture.communication, architecture.persistence, architecture.modules, architecture.records | architecture.patterns, architecture.evolution |
| [base/conventions.md](../profiles/coding/base/conventions.md) | 12 | style.language, style.naming, style.functions, style.flow, style.mutability, style.comments, style.types, style.configuration, style.formatting, style.cleanup | style.absence, style.compatibility |
| [modules/testing.md](../profiles/coding/modules/testing.md) | 12 | testing.levels, testing.coverage, testing.doubles, testing.design, testing.scenarios, testing.baseline, testing.flakiness | testing.strategy, testing.regression, testing.legacy, testing.execution, testing.completion |
| [modules/errors.md](../profiles/coding/modules/errors.md) | 8 | errors.handling, errors.representation, errors.retries, errors.resilience, errors.public, errors.consistency | errors.propagation, errors.diagnosis |
| [modules/observability.md](../profiles/coding/modules/observability.md) | 3 | observability.logging, observability.privacy, observability.signals | — |
| [modules/dependencies.md](../profiles/coding/modules/dependencies.md) | 3 | dependencies.approval, dependencies.versions | dependencies.selection |
| [languages/go.md](../profiles/coding/languages/go.md) | 1 | dependencies.go | — |
| [modules/security.md](../profiles/coding/modules/security.md) | 4 | security.design, security.secrets, security.access, security.findings | — |
| [modules/performance.md](../profiles/coding/modules/performance.md) | 5 | performance.optimization, performance.database, performance.cache, performance.concurrency | performance.resources |
| [modules/git.md](../profiles/coding/modules/git.md) | 11 | git.authorization, git.branches, git.branchname, git.message, git.atomicity, git.sensitive, git.staging, git.conflicts, git.pullrequest, git.review | git.workspace |
| [modules/refactoring.md](../profiles/coding/modules/refactoring.md) | 10 | refactor.steps, debt.signals, debt.priority, debt.tracking, refactor.rewrite | refactor.scope, refactor.cleanup, refactor.legacy, refactor.deprecation, refactor.simplification |
| [modules/documentation.md](../profiles/coding/modules/documentation.md) | 10 | docs.readme, docs.organization, docs.api, docs.examples, docs.changelog, docs.versioning, docs.updates, docs.agentfiles | docs.purpose, docs.maintenance |
| [base/workflow.md](../profiles/coding/base/workflow.md) | 12 | workflow.research, workflow.delegation, workflow.ambiguity | workflow.intake, workflow.plan, workflow.implementation, workflow.context, workflow.blockers, workflow.review, workflow.delivery, workflow.learning, workflow.effort |

## Verification

Run from the harness root after editing sources. Review the generated diff.
When deliberately changing the rule inventory, review the baseline assertions
in evaluations/modules.test.mjs and update the documentation accordingly.

```sh
npm run validate
./cli/harness.mjs conflicts --project .
./cli/harness.mjs sync --project .
./cli/harness.mjs check --project .
npm test
```
