# Manage private integrations

The installer connects local POSIX clients to an initialized project using the
[session adapters](sessions.md). It manages command hooks and the read-only MCP
server. Use [sync](native-loading.md) independently for shared instructions and
skills. The installer leaves project files, personal instructions, memory records,
client binaries, credentials, trust decisions and model subscriptions alone.

Use [one installation per agent](projects.md) with `harness project add` and
`harness install --multi` to select registered worktrees and monorepo packages
from the working directory.

## First pinned installation

Use a trusted checkout, Node 22 or later, and a trusted PATH. Run npm ci in the
harness checkout. In the consumer root, use the installed binary or an absolute
path to cli/harness.mjs. Initialize the consumer once if it has no configuration.
Close clients that write settings before making changes.

```sh
harness init --progressive
harness memory init --project .
harness install --agent claude --dry-run
harness install --agent claude
harness doctor --integrations --agent claude
```

Omit --agent to install for detected CLIs on PATH. The supported names are
codex, claude, gemini, cursor and copilot. Detection checks executable paths
outside the consumer. Cursor candidates include cursor-agent, a Cursor-owned
agent path and cursor. An explicit name can prepare a profile before the client
is available. A desktop app with no CLI on PATH needs an explicit name.

Installation enables project recall and session-end consolidation when the
client invokes the trusted hooks. Injected context can reach the client's model
provider. Choose clients authorized for this project. Personal recall is off
unless explicitly requested with --include-personal after memory init --personal.
The default budget is 384 tokens. See [memory boundaries](memory.md).

## Operations

```sh
harness install --agent gemini --only hooks
harness install --agent gemini --only mcp
harness update --agent gemini --budget 256 --project-only --dry-run
harness update --agent gemini --budget 256 --project-only
harness doctor --integrations --agent gemini --json
harness uninstall --agent gemini --only hooks
harness restore --agent gemini
harness uninstall --agent gemini
```

- Install adds missing components. Repeating the same request leaves the files
  and previous backup unchanged. Use update to change existing options.
- Update regenerates installed components with the current harness and Node
  paths. Omitted options retain the previous budget and personal setting per
  component. --project-only turns personal recall off. Re-run after moving the
  executable or changing Node versions. Restart the client and recheck trust.
- Doctor with --integrations runs client --version probes, checks the memory
  binding, receipt, launch assertion if supplied, and generated definitions.
  It reports missing clients, edited entries and stale commands. It does not
  start model sessions, verify hook trust or guarantee runtime compatibility.
  Plain doctor remains the shared instruction check.
- Uninstall removes owned entries and empty containers it created. Unrelated
  edits survive. Empty directories and the private restore receipt remain.
- Restore reverses the last successful change for the selected agent, including
  an uninstall. It operates on the whole agent transaction. Running it again
  swaps the two versions. Use --agent to avoid reversing unrelated operations.
  Without an agent, update, uninstall and restore examine profiles with receipts.

All commands support --project DIR and --json. Use --dry-run for previews.
Exit 0 indicates success, 1 indicates missing coverage or drift, and 2 indicates
a blocked request or transaction error. Check the report before retrying.

## Client locations

| Client | Hooks | MCP |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/mcp/) | hooks.json | config.toml |
| [Claude Code](https://code.claude.com/docs/en/mcp) | settings.json | Project entry (user entry with --multi) in ~/.claude.json or CLAUDE_CONFIG_DIR/.claude.json |
| [Gemini CLI](https://geminicli.com/docs/tools/mcp-server/) | settings.json | Same settings.json |
| [Cursor](https://cursor.com/docs/context/mcp) | hooks.json | mcp.json |
| [Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers) | hooks/agent-harness.json | mcp-config.json |

Paths are relative to the user directories in the [adapter guide](../adapters/README.md)
unless specified. Claude settings require strict JSON. Other JSON destinations
can retain comments and trailing commas. Codex uses a dedicated TOML table.
Pre-existing manual integrations with the same name are never adopted silently.

## Isolation and recovery

In pinned mode, use a dedicated client profile per project and user. A managed
profile cannot be rebound while components remain installed. Use the same
trusted environment for installation and runtime. Uninstall before moving or
retiring the checkout. Binding a fully uninstalled profile to a new project
replaces its previous undo point. Never reuse an MCP process across workspaces.
For Codex launched from CODEX_HOME, follow the per-launch assertion in the
[session guide](sessions.md#binding-and-process-boundaries).

An owner-only .agent-harness/AGENT.json receipt under the client directory
keeps the active and previous managed fragments and container ownership.
The checksum detects accidental edits. It is not authentication against a
process with the same OS privileges. Receipts contain local paths and binding
identifiers. Never publish them. Unrelated settings and credentials stay out
of backups. Keep independent backups for whole-profile disaster recovery.

The installer preflights every selected client before writing. Linked files,
unsafe destinations, invalid syntax, duplicate keys, collisions, changed
managed entries and mismatched identities stop the operation. Each replacement
uses a temporary file and rename. An ordinary failure rolls back earlier writes
while preserving intervening edits. This is not a filesystem-wide transaction.
A crash or incomplete rollback may leave a .pending journal. Stop all writers,
compare the managed fragments with the receipt and journal, and reconcile them
before clearing the journal. Never bypass an unexplained conflict.

## Verification

Run `node --test evaluations/integrations.test.mjs` for the five synthetic
profiles. Separate local probes verified MCP discovery and removal with Codex
0.180.0-alpha.5.1 and Claude Code 2.1.62 in temporary profiles. Codex also
enumerated the three hook definitions. No provider request was needed.
