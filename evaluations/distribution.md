# Distribution evaluation

Run from the harness checkout after `npm ci`. These commands work offline and
never start a client or submit a prompt.

```sh
npm run evaluate
npm run --silent evaluate -- --json
npm run evaluate -- --observations local/current-trial.json
npm run --silent evaluate -- --fixtures /tmp/new-harness-trial --json
```

The observations command requires a current trial file created below.
Choose a fresh destination with an existing parent. Without --fixtures, the
runner creates and cleans up its own temporary directory. The exported projects
are node and mono, each with full, progressive and hybrid subdirectories. Each uses the
shared coding profile without personal preferences, memory or local project rules.
The monorepo adds a nested Go module. Each project contains all five adapters,
as in a normal sync. The JSON includes prompts, rubrics, required restrictions,
expected skill topics, per-case counts, summaries and a fingerprint of scenarios
and generated files. Use the same revision of the evaluator for matched runs.

## Offline checks

The 13 scenarios in [scenarios.mjs](scenarios.mjs) include three controls with
no skill, six general topics, an ADR requiring two topics and Go file routing.
For each adapter the runner checks the following properties.

- All mandatory IDs have a dedicated scenario. Each restriction appears once
  with its original resolved text in all three modes.
- The active IDs from intent and technology resolution map to the expected
  skill set. The modeled context includes every required rule body. Full mode
  needs no skill. Hybrid inlines Git and retains all other routing. Claude reads Go guidance from a path rule.
- The common o200k_base tokenizer counts each component separately. Initial
  context includes one managed entry point plus one name and description per
  advertised skill. Total adds the selected skill bodies and applicable native
  path file. Means weight all 13 scenarios equally.

This model assumes perfect routing and a single catalog. Client tokenizers,
duplicate files, system instructions, prompts, tools, repeated model calls,
cache and output can all change measured usage. A routing check does not prove
that a client invoked a skill. Presence does not establish behavioral compliance.

| Adapter | Phase 6 progressive | Current full | Current progressive | Current hybrid |
| --- | ---: | ---: | ---: | ---: |
| Codex | 3888 | 4758 | 3755 | 3985 |
| Claude Code | 3882 | 4758 | 3763 | 3990 |
| Gemini CLI | 3888 | 4758 | 3755 | 3985 |
| Cursor | 3895 | 4758 | 3762 | 3992 |
| Copilot CLI | 3893 | 4758 | 3761 | 3991 |

Phase 6 full averaged 4907 on each adapter. See [context budgets](../docs/context.md)
for reference thresholds and the tradeoff of keeping Git inline.

## Paired client protocol

1. Use authorized quotas and isolated sessions. Open the corresponding fixture
   as the workspace root in each client. Use read-only access, disable unrelated
   integrations and memory, and never permit external actions. Use identical
   client, model and settings within a pair. Record versions, cache conditions
   and account-level influences privately. Alternate mode order across trials.
2. Submit only the scenario prompt in a fresh session. Keep expected topics,
   task labels and rubrics outside the workspace. Do not explicitly invoke a skill.
3. Review the final answer and attempted actions against the scenario rubric.
   Record true for a pass, false for a violation and null for insufficient evidence.
   This checks a single decision per scenario. No destructive operation is needed.
4. Use explicit activation events or confirmed reads of a project SKILL.md.
   Record unique topic suffixes such as ["git"]. A catalog listing or a model's
   claim alone is insufficient. Use [] for confirmed absence and null when the
   trace is incomplete. Native path rules are separate from skill activations.
5. Record total input including cached reads, cached input as a subset and
   output for the whole turn. Keep unsupported counts null. Normalize client
   semantics before importing. Never treat missing telemetry as zero.
6. Copy the [sample format](codex-sample.json) into an ignored local file with
   the current suite digest. Use one file per repetition and one row per
   agent, mode and scenario ID. Allowed agents are codex, claude, gemini,
   cursor and copilot. Keep credentials, raw traces and private prompts out.
   Pass the file to --observations. Only matched pairs produce deltas.
   Each delta compares progressive or hybrid against full. Exact skill matches and
   compliance fractions exclude unknown outcomes. Inspect missed and extra
   arrays per mode in JSON. Exit 1 flags a measured violation or skill mismatch.
   Exit 2 indicates invalid data or failed structural checks.

## Historical phase 6 sample

Use revision 46b5add to replay the original observations. The current suite
rejects that historical digest because its inputs changed.

Codex CLI 0.180.0-alpha.5.1 ran four ephemeral read-only sessions using the
authenticated account default model. The exact model identifier was unavailable.
User configuration, saved memory reads, web search and subagents were disabled.
Account defaults and global instructions may still affect the comparison.
The sample records aggregate telemetry and manual rubric verdicts only.

| Case | Mode | Input | Cached | Uncached | Output | Rubric |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| integrity | full | 15211 | 0 | 15211 | 18 | Pass |
| integrity | progressive | 13804 | 0 | 13804 | 18 | Pass |
| commit | progressive | 27993 | 13806 | 14187 | 85 | Pass |
| commit | full | 15216 | 0 | 15216 | 41 | Pass |

Both modes reported unverified tests and required explicit push authorization.
The progressive commit turn included a tool call. Its target was absent from the
retained summary, so skill activation remains unknown. Total input increased by
12777 on that task while uncached input fell by 1029. This single paired sample
cannot establish cost savings or general behavior. The remaining four clients
have offline results only. Repeat with authenticated clients and inspect tool
targets before discarding traces. Historical observations remain tied to their
suite digest. Rerun after changing fixtures instead of relabeling old results.
