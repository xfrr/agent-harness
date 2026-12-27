# Progressive native loading

The harness checkout uses progressive distribution. Existing consumers default to
full output until they opt in. In a new consumer directory, run the installed CLI:

```sh
harness init --progressive
harness sync --dry-run
harness sync
harness doctor
```

For an existing project, keep its profile and set the distribution field in
`.harness/config.yaml`. The init command preserves existing files.

```yaml
version: 1
profile: coding
distribution: progressive
```

From the harness checkout you can also use `./cli/harness.mjs sync --project DIR`.
Commit the generated files with the configuration. Resync after editing rules,
changing profiles or adding or removing technology markers. Clients can discover
committed skills without installing the harness. Reload the workspace or start a
new session after changing generated files.

## Review and repair generated instructions

Start with `harness sync --diff`. This read-only preview shows current lines
with `-` and proposed lines with `+`. Line numbers for shared files are
relative to the managed block. Keep the output private if you suspect someone
pasted sensitive text into a block. Exit 0 means current, 1 means pending
changes and 2 means an integrity failure or command error.

A quote substitution, a wrapped line or a line-ending conversion can change
the SHA-256 digest. The typography hint is approximate. Normal sync and check
still reject every digest mismatch.

Review the diff and save any intentional edits in the rule sources first.
To discard edits inside a managed block or a generated skill or scoped rule,
use the following sequence. Omit the agent filter to cover all project targets.

```sh
harness sync --agent codex --diff
harness sync --agent codex --repair --dry-run
harness sync --agent codex --repair
harness check --agent codex
```

Repair also applies ordinary pending updates in the selection. It restores an
edited target only when the stored digest matches the freshly generated
content. It never signs the edited text. A digest checks consistency and
cannot authenticate the origin of a file. Text outside shared blocks stays
intact. If markers are damaged or ambiguous, or the source has changed since
the last generation, recover the original block from a trusted revision and
run sync again. Keep pruning separate. Personal destinations and the legacy
copy command do not support these options.

## Protect files from automatic formatting

Run `harness sync --protect-format --diff` to preview exclusions, then
`harness sync --protect-format` to sync and append exact root-relative file
paths to the project's [Prettier ignore file](https://prettier.io/docs/ignore).
Commit `.prettierignore` with the generated files. The exclusion covers each
whole file, including manual notes outside a block. Use `--agent NAME` to limit
the selection. Existing comments and patterns stay in place. Review any
negation patterns, repeat the command after adding new targets and remove
obsolete entries manually after pruning.

This works with formatters that honor the project's `.prettierignore`.
Configure other editor actions and hooks separately. Use `harness check` in
CI to catch changes from any source.

## Compact AGENTS.md

This checkout enables `compactAgents: true` in `.harness/config.yaml`. The
setting is optional and defaults to false. It groups adjacent plain rules by
topic in the shared Codex and Cursor file. Rule IDs, order, mandatory sections
and skill routing stay intact. Other destinations keep their standard layout.
The 200-line check applies to this checkout. Longer consumer files are never
truncated to meet it.

Use the checkout CLI to sync this project. Older releases, including 1.1.0,
reject the new key. Omit it when targeting an older binary.

## What loads when

1. Sync detects markers in the consumer tree and resolves shared inputs. The
   ordinary entry points keep baseline guidance and all applicable restrictions.
   User preferences, temporary profile selections and private tasks stay separate.
2. The engine resolves task-specific contributions with the same priority rules
   as compose. It groups additional sections into topic skills. The coding profile
   provides architecture, documentation, Git, observability, performance and
   refactoring. Custom task rules outside these modules use harness-tasks.
3. Clients choose skills using their descriptions or explicit invocation. A skill
   contains its topic's eligible sections. Each section lists relevant task labels.
   A plus joins required labels, and commas separate alternative matches.
   For an exact intent-specific preview use `harness compose --auto --intent commit`.
4. The detected Go rule uses native file filters or a dependency-selection skill.
   Whole-project sync scans all subtrees. For a narrow preview use
   `harness compose --scope services/api`. Native clients decide which file matches
   apply. A skill description is guidance and cannot enforce access control.

## Client compatibility

| Client | Entry point | Skills | Go in a detected project |
| --- | --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | AGENTS.md | .agents/skills | harness-go |
| [Claude Code](https://code.claude.com/docs/en/skills) | CLAUDE.md | .claude/skills | [.claude/rules with paths](https://code.claude.com/docs/en/memory) |
| [Gemini CLI](https://geminicli.com/docs/cli/skills/) | GEMINI.md | .agents/skills | harness-go |
| [Cursor](https://cursor.com/docs/context/skills) | AGENTS.md | .agents/skills | [.cursor/rules with globs](https://cursor.com/docs/context/rules) pointing to harness-go |
| [Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-skills) | .github/copilot-instructions.md | .agents/skills | [.github/instructions with applyTo](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions) pointing to harness-go |

For a Git review try `$harness-git` in Codex or `/harness-git` in Claude Code.
Gemini CLI may request consent before activation. In clients without skill discovery,
ask the agent to read the matching SKILL.md from the directory in the entry point.
Copilot surfaces differ in feature support. Some clients discover several base
files or both skill directories. Discovery, precedence and duplicate handling
depend on the installed client. This integration does not control remote accounts.

## Ownership and cleanup

The harness manages blocks inside entry points and entire generated skill and path
rule files. A trailing checksum covers the front matter and body. Edit the sources.
Unmanaged collisions, modified generated files and linked output directories stop
sync before normal writes. Review generated instructions in trusted repositories.
No generated skill needs scripts, tool grants or hooks.

Use `harness check` in CI. Doctor lists destinations, including inactive files left
by a profile or mode change. To return to full distribution set distribution to
full, then review `harness sync --dry-run`. Only after checking the obsolete paths,
run `harness sync --prune` to remove those intact generated files. Directories and
unmanaged files are retained. The removal option is explicit. Writes are sequential.

Prefer syncing all five adapters. With --agent, shared destinations still affect
every reader of that path. Switching mode for only one agent can leave other
entry points or skill references out of date. Check all destinations afterward.

## Hybrid distribution

For new coding projects, use `harness init --hybrid`. For an existing coding project,
edit the distribution field. This example keeps Git in the entry point.

```yaml
version: 1
profile: coding
distribution: hybrid
inline: [git]
```

Omit inline to get the same Git preset. Supply a nonempty list of distinct topics
to replace that preset. Choose architecture, documentation, git, observability,
performance or refactoring. Hybrid retains progressive technology routing and
task-specific project skills. An inline topic retains its task conditions and
leaves the discovery catalog. The resolver still applies overrides and restrictions
before distribution. Session selectors remain unchanged. Other profiles and modes
reject inline. Use progressive to defer all eligible topics.

Run `harness sync --dry-run` before migrating. Review obsolete generated skills
and use the explicit cleanup procedure above. Recheck all clients after migration.
See the [context budgets](context.md) before choosing a preset.
