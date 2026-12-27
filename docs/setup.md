# Install and configure Harness

See [standalone releases](releases.md) for installation without a checkout,
private storage paths, compatibility, updates and rollback.

## Bash on macOS and Linux

Use Node.js 22 or later. From a stable, trusted checkout run

```bash
npm ci
npm run install:cli
hash -r
command -v harness
harness --help
```

The installer links the checkout executable beside the active Node binary if
that directory is writable. Otherwise it uses ~/.local/bin. To choose a
specific user directory, run the following and keep the export in your Bash
startup file if the directory is missing from PATH.

```bash
npm run install:cli -- --dir "$HOME/.local/bin"
export PATH="$HOME/.local/bin:$PATH"
```

Keep Node on PATH. With a version manager the default link may be specific to
one Node version. The link uses this checkout's code, dependencies and memory
location from every working directory. Update the checkout and rerun npm ci
when dependencies change. Run `npm run uninstall:cli` with the same Node and
directory options before moving the checkout. The installer refuses to replace
or remove unrelated commands. Unlinking leaves client integrations in place.

## Set up a workspace

Close clients that write settings. From the trusted consumer root run

```bash
harness setup --dry-run
harness setup
harness doctor --all
harness project status
```

Select agents by comma-separated name or enter none. Review the plan before
confirming. Only detected clients are selected by default. Specify --agent
repeatedly for explicit selection including desktop apps. Use --no-agents for
registration only. Outside a terminal use --dry-run or explicitly apply with
--yes. For example, run `harness setup --agent codex --agent claude --yes`.

A fresh root receives the progressive coding profile and shared instructions
for all clients. Existing configurations retain their profile and distribution.
Pass --sync to refresh existing shared files. The agent selection controls
private integrations only. Registration retains existing budgets and personal
settings. New projects start with project-only recall. Review
[project boundaries](projects.md) before registering a checkout. Registration
makes the root available to **all** existing multi-project integrations.
Recalled context may reach model providers.

From a registered subtree, setup targets the registered root. Use an explicit
--project DIR to create an independent package scope. Preview checks client
fragments without creating a registry. Initialization, shared sync, registration
and the client transaction are separate steps. If a later step fails, earlier
steps can remain. Review the diagnostic report and retry after correcting the
cause. No preview guarantees future write access.

## Migrate a pinned client

Run from the original project with the original user and storage environment.
Interactive setup shows the migration in its plan. For scripted use run

```bash
harness setup --agent claude --migrate --dry-run
harness setup --agent claude --migrate --yes
harness doctor --all --agent claude
```

The migration keeps managed components, per-component budgets and personal
flags. Personal recall still requires project opt-in. Claude MCP moves from
local to user scope. Modified fragments, conflicting settings and mismatched
bindings block migration. Selected client files and receipts are committed
together. Restart clients after changing modes. To undo the last client
transaction use `harness restore --agent claude` from the original root before
making further changes. This leaves shared files and registration intact.

## Diagnose and manage projects

- `harness project status --json` checks all enabled registrations, private
  memory availability and shared instructions. Missing roots remain visible.
- `harness project list` shows budgets and personal opt-ins. Use
  `harness project current` to check selection. Use project add or remove
  with --project DIR to change the [registry](projects.md).
- `harness doctor --all --json` combines project checks with local client
  version probes, receipts, managed fragments and suggested actions. Use
  --agent NAME to restrict client checks. Keep diagnostics private.
- Exit 0 means healthy, 1 indicates drift or no detected clients, and 2
  indicates a blocked operation or invalid arguments. For detailed checks
  use doctor for shared files and doctor --integrations for clients.
