# Context budgets and regression checks

The harness keeps one editable English source for each coding decision. Phase 7
shortened conventions, workflow, testing and Git prose after comparing the
affected rules with revision 46b5add. That pass preserved Core and mandatory text.
Manual review covers the meaning of prose. The automated contract checks source
metadata, routing and restrictions. It cannot prove semantic equivalence.

## Measure a consumer

Run from the harness checkout with development dependencies installed.

```sh
npm run budget
npm run --silent budget -- --project examples/project --json
npm run budget -- --project . --limits evaluations/budgets.yaml
npm run evaluate
npm test
```

The [limits file](../evaluations/budgets.yaml) supplies provisional ceilings.
Use a complete alternative file with --limits for consumer-specific thresholds.
All limits are positive integers in o200k_base tokens. Module names are paths
relative to the profile without .md. Skill names omit the harness- prefix.
Optional overrides apply to matching names only. Check the names in the report.

| Check | Default limit | Measurement |
| --- | ---: | --- |
| Core | 550 | Policies and defaults |
| Profile | 4300 | All selected profile sources |
| Each module | 460 | One profile source, with 465 for base/workflow |
| Each skill | 530 | Largest generated body across clients, with 375 for git |
| Initial full | 5100 | Entry point per client |
| Initial progressive | 3700 | Entry point and catalog per client |
| Initial hybrid | 4000 | Entry point with inline topics and remaining catalog per client |

Source budgets sum separately encoded Markdown sections, including inactive or
overridden contributions. Delivery budgets use the generated managed block and
modeled skill catalog, including shared project rules. They exclude personal
preferences, unmanaged text and client overhead. Skill front matter contributes
name and description to discovery. File-specific loads enter the scenario totals.
These measurements overlap and should never be summed.

The budget command measures proposed output without writing it. A negative
remaining count exits 1. Invalid inputs exit 2. Limits never truncate instructions,
change permissions or silently move rules. Use the command as a CI gate alongside
sync checks. A successful sync alone makes no budget assertion.

## Choose a distribution

Full loads everything. Progressive minimizes initial instructions in these fixtures.
[Hybrid](native-loading.md#hybrid-distribution) keeps frequently needed topics in
the base and removes the corresponding skill lookup. The preset uses Git because
the phase 6 Git trial included an additional tool call of unknown target.
This is a hypothesis to test with a project's workload.

In the Node Codex fixture, inlining Git adds 285 initial tokens and avoids a
362-token modeled skill body when Git is needed. The net saving is 77 on that
task. With one independent task per session, ignoring retrieval overhead, Git
would need to appear in about 79% of tasks to break even. Caching, tool turns,
multiple tasks per session and native clients can change this result. This
checkout retains progressive delivery.

## Review a regression

- Run npm test to check this checkout, all three fixture modes and all adapters.
  npm run evaluate also checks routing, mandatory text and scenario coverage.
- [Phase 6](../evaluations/phase6.json) pins the original manifest, source
  front matter and mandatory bodies through digests. The current contract keeps
  the original metadata digest and pins the reviewed restriction wording
  separately. Three clarifications specify when to recommend credential rotation
  (`security.secrets`), inspect Git history (`git.authorization`) and use SemVer
  (`docs.versioning`). Authorization and disclosure boundaries remain in force.
  The corresponding P0 digests were updated without changing token limits or
  the historical snapshot.
- The [context baseline](../evaluations/context-baseline.json) records the
  maximum initial count per mode and maximum total per mode and scenario across
  adapters. Each adapter must stay within 1% of those reference maxima. This
  provisional margin allows small edits. It can miss small increases in clients
  that started below the maximum. Missing or duplicate cases fail separately.
- Inspect failing rows and source changes. Restore lost guidance first. For an
  intentional increase, compare the JSON report with the checked-in reference,
  explain the added value and review the specific limits in the same change.
  Never refresh a baseline automatically on a failing check. Preserve historical
  observations and collect fresh data for changed suites.
