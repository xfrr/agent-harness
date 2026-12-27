# Agent Harness

A shared instruction specification for AI assistants. Write project Markdown in English.

## Quick start

See [GitHub releases](docs/github-releases.md) for verified installation,
`harness self check`, version proposals and publishing.

For a checkout-independent installation, see [standalone releases](docs/releases.md)
and the [changelog](CHANGELOG.md). Use `harness --version` to identify the CLI.

For development with Node.js 22 or later, run `npm ci` and `npm run install:cli` here.
From a trusted project, run `harness setup`, then `harness doctor --all`.
Use `harness project status` for a private overview of registered workspaces.
See [Bash installation, migration and diagnostics](docs/setup.md).

## Composition

Read the [metadata schema](docs/front-matter.md). Start with the [composition specification](docs/composition.md), the [manifest](harness.yaml)
and the [acceptance cases](evaluations/README.md). Policies constrain every layer.
Within a scope, task instructions take precedence over project rules, personal
preferences, the selected profile and Core defaults, in that order.

- `core/policies/` covers security, privacy and integrity.
- `core/defaults/` supplies fallback behavior.
- `profiles/` contains the [modular coding profile](docs/coding-profile.md) and single-file research and personal assistance profiles.
- `local/preferences.md` holds optional private settings in each user's checkout.
- [Private memory](docs/memory.md) stores optional personal and project records
  outside the checkout. Use separate checkouts per user for local preferences.
- `skills/` and `workflows/` are reserved for future integrations.

The [example project](examples/project/.harness/project.md) and its
[configuration](examples/project/.harness/config.yaml) illustrate consumer inputs.
Keep generated files separate from inputs. Never publish private session instructions.

## Native loading

This checkout uses [progressive native loading](docs/native-loading.md).
Run `./cli/harness.mjs sync --project .` after source changes. The base files
retain restrictions and shared defaults. Clients discover specialized skills
when relevant. Existing consumers keep full mode unless configured otherwise.

## CLI

Run `npm ci` once with Node.js 22 or later. From the repository root, try:

```sh
./cli/harness.mjs detect
./cli/harness.mjs compose --auto
./cli/harness.mjs compose --profile coding
./cli/harness.mjs compose --profile coding --file go.mod --intent commit
./cli/harness.mjs explain checks.depth --private
./cli/harness.mjs conflicts --project examples/project
```

See [technology detection](docs/detection.md) for monorepos, [activation](docs/activation.md) for selective composition and the [command guide](cli/README.md) for session options, JSON and exit codes.

## Verification

Run the following commands from the repository root with Node.js 22 or later.

```sh
npm ci
npm run validate
npm test
```

The tests cover the engine, front matter, a reference model and the [native file adapters](adapters/README.md).
Client selection, enforcement and scheduling depend on the host. The memory CLI
accepts structured observations and reports due reviews on request.

## Distribution evaluation

Use `npm run budget` for [context limits and hybrid routing](docs/context.md).
Run `npm run evaluate` after installing development dependencies. The [evaluation
guide](evaluations/distribution.md) covers offline comparisons, disposable projects,
skill selection, restriction checks and measured client observations.

## Session automation

See [session integration](docs/sessions.md) for private lifecycle hooks, the
read-only MCP server and CLI fallback. Run `./cli/harness.mjs session --help`.
Configuration is opt-in and separate from shared project sync.

## Installation and maintenance

See [private integration management](docs/integrations.md) for automatic CLI
detection, previews, installation, updates, diagnostics, undo and removal.
Use `harness install --help` and `harness doctor --integrations`. Keep shared
instruction sync separate from private client configuration.

Use [one installation per agent](docs/projects.md) with `harness project add` and
`harness install --multi` to select registered worktrees and monorepo packages
from the working directory.
