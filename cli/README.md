# Harness CLI

See [standalone releases](../docs/releases.md) for installation without a checkout,
private storage paths, compatibility, updates and rollback.

See [progressive native loading](../docs/native-loading.md) for opt-in skills, path rules and cleanup.

Run `npm ci` in the harness checkout. Use `./cli/harness.mjs` there or the
absolute path from a consumer directory. The package also exposes a `harness`
binary when installed. No global installation is needed.

See [setup](../docs/setup.md) for Bash installation, interactive onboarding,
migration, `harness doctor --all` and `harness project status`.

See [GitHub releases](../docs/github-releases.md) for the hosted installer,
`harness self check --repo OWNER/NAME` and signed updates.

## Commands

```sh
./cli/harness.mjs compose --project examples/project
./cli/harness.mjs compose --profile coding --private
./cli/harness.mjs explain checks.depth --private
./cli/harness.mjs conflicts --project examples/project --json
```

- `compose` prints active Markdown instructions to stdout. Capture the output
  only after checking the exit code. The command never writes project files.
- `explain <id>` prints every origin and decision in priority order. The first
  eligible override wins. Merge and restrict accumulate distinct bodies.
  Exact duplicates retain their source in the trace.
- `conflicts` reports incompatible scopes or strategies for the same ID and
  repeated definitions within one layer across files. It cannot infer semantic
  contradictions in prose or enforce tool permissions.

## Detection

Use `detect --project DIR --json` to inspect local evidence and profile activation.
Use `--auto` with compose, explain or conflicts. A project-relative `--scope DIR`
implies detection and isolates a subtree. See [detection](../docs/detection.md).

## Explicit selection

Use `--select` for the always-active set. Repeat `--file PATH` and `--intent NAME`
to supply labels for a session. Either flag implies selection. Use the same flags
with compose, explain and conflicts. The separate `--task FILE` flag reads a task
instruction document. See [activation](../docs/activation.md) for examples.

## Inputs and privacy

All three commands use the same options. The default audience is shared. The
consumer root defaults to the current directory. Use `--project DIR` to change it.
The optional consumer config selects one profile. Use `--shared` to reject any
session options explicitly. Shared output excludes personal settings and tasks.

- `--profile NAME` selects a session profile instead of the configured one.
- `--private` loads optional local preferences from the harness checkout.
- `--task FILE` reads explicitly supplied task rules in the [metadata format](../docs/front-matter.md)
  for this invocation only. Use only a trusted file you selected yourself.
- `--json` returns the full composition with traces or an array of explanations
  or conflicts. JSON traces can include superseded text.

Any session option makes output session-specific. Keep session output and traces
private. Use identical options to diagnose the same composition.

Exit 0 means success. Exit 1 means an unresolved structural conflict affecting
the requested output. Compose emits no partial instructions. Exit 2 indicates
invalid input such as a malformed document, forbidden scope, missing policy,
unknown profile or unknown rule. File order never breaks ties.

## Native adapters

See the [adapter guide](../adapters/README.md) for user and project destinations,
examples and limitations. Use explicit `--project DIR` for consumer repositories.

Positional `sync DIR` and `check DIR` retain the old AGENTS.md copy behavior for
unconfigured directories with no managed AGENTS.md. They switch to native composition
when .harness or a managed AGENTS.md is present. The CLI now requires the package.

## Private memory

See [private memory](../docs/memory.md) for initialization, host identity,
structured learning, selective recall, revision history and erasure. Use
`harness memory --help` for operations. Only session compose accepts --memory,
with an explicit project. The optional --include-personal, --topic and --budget
flags select private reference data. No memory scope is opened by default.

## Session lifecycle

Use `harness session --help` and the [session guide](../docs/sessions.md) for
private hook and MCP configuration, start, staged observations and completion.

## Integration management

[Manage hooks and MCP](../docs/integrations.md) with install, update,
doctor --integrations, uninstall and restore. Use --dry-run before writes.

Use [one installation per agent](../docs/projects.md) with `harness project add` and
`harness install --multi` to select registered worktrees and monorepo packages
from the working directory.
