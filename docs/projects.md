# One installation per agent

Register trusted roots privately, then install hooks and MCP once per user and
agent. Adding another checkout needs no client configuration changes. Shared
instructions still use init and sync in each consumer. Use a stable, trusted
harness executable outside disposable worktrees.

## First use

Run init only for roots without an existing harness configuration. The example
assumes the harness executable is on PATH and both directories already exist.

```sh
harness init --progressive --project /work/app
harness project add --project /work/app
harness install --multi --agent claude --dry-run
harness install --multi --agent claude
harness doctor --integrations --agent claude --project /work/app
harness project add --project /work/app-fix
harness project list
```

Here app-fix is a Git worktree that already contains the tracked configuration.
Register each worktree independently. Omit --agent to target detected clients
or specify codex, claude, gemini, cursor or copilot. For manual setup use
`harness session config --multi --agent claude --format hooks` and repeat with
`--format mcp`. Claude uses user scope in this mode. Review the
[installation guide](integrations.md) before enabling context delivery to a client.

## Selecting a project

```sh
cd /work/app/packages/api
harness project current
harness session start
harness memory recall --active
harness compose --memory --active
```

The closest registered ancestor of the physical working directory wins.
Current reports the root, relative subtree, budget and personal setting as
private JSON. Ordinary packages inherit the monorepo memory. To isolate the API
package, run these commands from its directory and restart the session.

```sh
harness init --progressive
harness project add --budget 256
harness project current
```

An unregistered .git file or directory, a .harness marker, a disabled entry or
a replaced root stops the search. No fallback uses Git remotes, branch names,
open files or the previous workspace. Switching branches in the same directory
keeps its memory. Start the agent in the intended package when scopes differ.
Run session stage and end in the same scope as start.

## Isolation and revocation

- Registration initializes private project storage. The registry uses the same
  [POSIX account and host identity](memory.md) in a separate namespace.
  Keep registry output private. Processes with the same OS privileges can
  access local data directly.
- Each recall uses the lower of the project and client limits. Both default to
  384 tokens and accept 1 through 2048. Personal recall requires initialized
  personal memory, project add --include-personal and a separate client or CLI
  --include-personal. Repeat project add --project-only to withdraw permission.
- Hook event and process directories must agree on the registered scope.
  Cursor user hooks require one workspace. For Codex servers launched from
  CODEX_HOME use the [per-launch assertion](sessions.md#binding-and-process-boundaries).
  Unknown or inconsistent scopes yield no hook context or MCP data.
- Start a separate MCP process per workspace. A running server checks the
  registration on each tool call. Restart after changing policy or switching
  projects. A client reusing a process without signaling a workspace change
  cannot be detected from tool arguments.
- Run `harness project remove --project /work/app-fix` to revoke automatic
  selection. The disabled boundary prevents accidental parent inheritance.
  Records remain available through explicit --project administration. Adding
  the same checkout again restores access with a new registration revision.
  Remove stale registrations before registering replacements at the same path.
  Already delivered context stays in the client.

## Migrating an existing installation

For migration with undo, use [harness setup --migrate](setup.md#migrate-a-pinned-client).
The manual alternative below replaces the undo point.

Close the client. A pinned installation continues to work independently.
To switch, uninstall managed components using the original root, then install
in multi mode. Each transaction replaces the previous undo point.

```sh
harness project add --project /work/app
harness uninstall --agent claude --project /work/app
harness install --agent claude --multi
harness doctor --integrations --agent claude --project /work/app
```

Update, diagnostics, uninstall and restore read the mode from the private
receipt. Uninstall leaves the registry and project memory in place.
