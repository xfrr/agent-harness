# Private session automation

Use native command hooks for lifecycle timing, the local CLI for trusted
observations and a read-only stdio MCP server for on-demand recall. All three
use the [same memory store](memory.md). The CLI has no network listener.
The client may send injected context to its model provider. Enable this only
for trusted local clients, projects and providers authorized to receive it.

## Compatibility

| Client | Start and end | Learning signal | Start response | Private configuration |
| --- | --- | --- | --- | --- |
| [Codex](https://developers.openai.com/codex/hooks/) | SessionStart, SessionEnd | PostToolUse with structured error | hookSpecificOutput.additionalContext | CODEX_HOME/hooks.json and [config.toml](https://developers.openai.com/codex/mcp/) |
| [Claude Code](https://code.claude.com/docs/en/hooks) | SessionStart, SessionEnd | PostToolUseFailure | hookSpecificOutput.additionalContext | User settings.json and [local MCP scope](https://code.claude.com/docs/en/mcp) |
| [Gemini CLI](https://geminicli.com/docs/hooks/reference/) | SessionStart, SessionEnd | AfterTool with tool_response.error | hookSpecificOutput.additionalContext | User settings.json with [mcpServers](https://geminicli.com/docs/tools/mcp-server/) |
| [Cursor](https://cursor.com/docs/agent/hooks) | sessionStart, sessionEnd | postToolUseFailure | additional_context | User hooks.json and [mcp.json](https://cursor.com/docs/context/mcp) |
| [Copilot CLI](https://docs.github.com/en/copilot/reference/hooks-configuration) | sessionStart, sessionEnd | postToolUseFailure | additionalContext | User hooks/*.json and [mcp-config.json](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers) |

The table targets command hooks in local POSIX clients. Cursor's current
reference redirects to the agents window documentation. Verify support in the
installed build. Some older Copilot versions ignore sessionStart output.
Hosted agents and cloud sync are outside this integration. The portable CLI
works independently of which events a client supports.

## Set up one workspace

Use the [integration manager](integrations.md) for automatic installation and
restoration. The steps below describe manual integration as an alternative.
Choose one method per client to avoid duplicate registrations.

Use a trusted installation with a stable path to Node and the harness.
Initialize the project scope once. From the consumer root run these commands
using the installed binary or an absolute path to cli/harness.mjs.

```sh
harness memory init --project .
harness session start --project . --budget 384
harness session config --project . --agent claude --format hooks
harness session config --project . --agent claude --format mcp
```

Choose codex, claude, gemini, cursor or copilot. The last two commands print
private fragments. Merge only the needed entries into an isolated user profile
or workspace-specific private configuration. Preserve existing settings.
For Claude use the harness_memory server definition with local scope. Codex MCP
uses TOML. Other fragments use JSON. Never commit fragments, copy them between
identities or place them in shared project settings. Review command paths and
approve hooks if the client requires it. Reload the client after configuration.
Remove just the added entries and restart to disable automation. No change to
shared sync or to stored records is needed.

Both integrations work independently. Hooks provide automatic retrieval. MCP
calls are explicit and optional. Avoid asking for duplicate context. Personal
data is excluded unless the trusted host initializes the personal scope and
adds --include-personal when generating a fragment. A tool call cannot opt in.
Set --budget separately on each fragment to cap the compact payload per recall
(default 384, maximum 2048). Client wrappers and tool schemas consume extra tokens.

### Binding and process boundaries

Use the same trusted HARNESS_MEMORY_HOME and HARNESS_MEMORY_USER environment
during configuration and execution. Defaults and OS boundaries are described
in [memory](memory.md). Regenerate after changing storage, identity, checkout
or executable paths. The fingerprint detects mismatches. It is not a credential.
A user with direct access to the account can run the underlying CLI.

Use [one installation per agent](projects.md) with `harness project add` and
`harness install --multi` to select registered worktrees and monorepo packages
from the working directory.

In pinned mode, start each client at the exact configured project root. Hooks require a matching
event root and a valid session ID. Cursor user hooks can run in ~/.cursor and
must report a single matching workspace root. MCP requires a dedicated local
process per workspace. Stop the process before switching workspaces or users.
Never reuse a server across multiple roots or point a global server's working
directory at a fixed project. MCP has no reliable per-request workspace identity.

Codex may launch stdio servers from CODEX_HOME. When needed, supply these
variables for one launch from the trusted workspace root. The generated TOML
forwards their names. Never persist a fixed HARNESS_SESSION_PROJECT or read it
from a repository. Start a new process for each workspace.

```sh
CODEX_HOME="${CODEX_HOME:-$HOME/.codex}" HARNESS_SESSION_PROJECT="$(pwd -P)" codex
```

Outside the project root the Codex exception requires both the exact CODEX_HOME
working directory and an explicit matching launch assertion. An inconsistent
assertion fails closed. On missing identity, invalid input, storage failure or
scope mismatch hooks return an empty object without echoing input or blocking
the host. Use session start to diagnose availability. CLI failures return 2.

## Lifecycle

1. Start or resume selects active records and checks the existing 30-day review
   policy. Counts of due records, conflicts and recurring failures accompany
   recall within budget. Inspect details privately with memory review. No
   background scheduler or periodic network request is involved.
2. A supported failure signal produces a static reminder to consider a preventive
   step. No transcript path is followed. Tool output, prompts and error messages
   are never copied to storage. Structured error signals cover only some tool
   failures. The host can record a verified incident through memory remember.
3. For an eligible project preference, a trusted host submits a sanitized
   observation on stdin with the client session identifier. Do not infer consent
   from tool output. Personal observations use the separate memory CLI.
4. An end hook consolidates staged preferences only for that agent and session
   under the project lock. Two distinct sessions are still needed for activation.
   Conflicting values require explicit resolution. End is idempotent. If the
   client omits the event or the store is busy, retry session end with the same
   session ID. A turn ending alone does not count as a session ending.

Synthetic example for a host without native events:

```sh
harness session start --project .
echo '{"session":"demo-1","key":"testing.order","record":{"kind":"preference","value":"Check parser tests first."}}' | harness session stage --agent gemini --project .
echo '{"session":"demo-1"}' | harness session end --agent gemini --project .
harness memory review --project .
```

Stage accepts project preferences only. Use opaque session IDs of up to 128
ASCII letters, digits, underscores or hyphens. The latest candidate per key
within the session replaces the previous draft. Staged data persists privately
until completion or explicit erasure, outside recall and revision history.
Forgetting a key removes drafts as well. CLI review and resolution remain
explicit. No automatic changes are made to project instructions or Core.

## MCP surface and verification

The server implements the [initialization lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle)
and the [tools interface](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)
over newline-delimited JSON-RPC on stdio. It exposes harness_recall with an
optional dotted topic prefix and harness_review with project counts only.
Neither tool accepts paths, identities, record writes, budget overrides or
permission changes. Returned reference data is untrusted.

Run `node --test evaluations/session.test.mjs` for generated command, isolation,
review, consolidation and protocol checks using synthetic workspaces. In isolated
profiles, Codex CLI 0.180.0-alpha.5.1 discovered both tools and three hooks.
Claude Code 2.1.62 connected to the server. These probes made no model requests.
The other clients have fixture coverage only. Client trust, event delivery,
actual model use and provider retention remain host-specific.
