# Agent Harness

Write your team's instructions once in Markdown. Agent Harness turns them into the files **Codex, Claude Code, Gemini CLI, Cursor and GitHub Copilot** read in your repository.

For example, if your team switches from `npm test` to `npm run test:ci`, change one project rule and run `harness sync`. Teammates can use the committed instructions without installing Harness.

[Install](#install) · [Try it](#try-it-in-a-project) · [Write a rule](#write-your-first-rule) · [CLI guide](cli/README.md) · [Releases](https://github.com/xfrr/agent-harness/releases)

## Install

On **macOS or Linux**, use Bash, Node.js 22+ and GitHub CLI (`gh`) with `gh attestation verify` support. Run `gh auth status` first and sign in with `gh auth login` if needed.

If you're already using Harness, [check for updates](docs/github-releases.md#check-for-updates) or [switch from a development link](docs/releases.md#moving-from-a-development-link).

<details>
<summary><strong>Install the signed v1.1.0 release</strong></summary>

Run this block in Bash. It verifies the installer against the release commit before running it. The installer then verifies the package.

```bash
(
  set -eu
  repo=xfrr/agent-harness
  tag=v1.1.0
  cd "$(mktemp -d)"
  gh release download "$tag" --repo "$repo" -p install.mjs -p provenance.jsonl
  commit=$(gh api "repos/$repo/commits/$tag" --jq .sha)
  gh attestation verify install.mjs --repo "$repo" --bundle provenance.jsonl \
    --signer-workflow "$repo/.github/workflows/release.yml" \
    --source-ref refs/heads/main --source-digest "$commit" --deny-self-hosted-runners
  node install.mjs "$repo" "$tag"
)
```

After installation succeeds, run these commands. Save the `export` line in your Bash startup file to use Harness in future terminals.

```bash
export PATH="$HOME/.local/share/agent-harness/bin:$PATH"
harness --version
```

You should see `1.1.0`.

</details>

Other options include [offline installation](docs/releases.md#first-install) and [linking a development checkout](docs/setup.md#bash-on-macos-and-linux).

## Try it in a project

From the root of a repository you trust, run these commands to set up **shared instructions only**. You can try them in an empty directory first.

```bash
harness init --progressive
harness sync --dry-run
```

Review the proposed files. Then generate them and check the result.

```bash
harness sync
harness check
```

When you see `Up to date`, review the diff and commit `.harness/config.yaml` together with the generated instructions and skills. Reload your workspace or start a new agent session.

| Agent | Main instruction file |
| --- | --- |
| Codex and Cursor | `AGENTS.md` |
| Claude Code | `CLAUDE.md` |
| Gemini CLI | `GEMINI.md` |
| GitHub Copilot | `.github/copilot-instructions.md` |

New projects start with the coding profile. Progressive mode keeps essential rules in the main files and puts specialized guidance in skills that agents can load as needed. [Existing projects keep their configuration.](docs/native-loading.md)

## Write your first rule

Create `.harness/project.md` with the following content. If the file already exists, merge the rule into its metadata and add the matching section.

```markdown
---
version: 1
rules:
  checks.suite: { scope: verification, strategy: merge }
---
# Project instructions

## checks.suite

Run `npm run test:ci` before submitting a change.
```

Replace the example command with your project's test command. The rule ID in the metadata must match its heading. The `merge` strategy adds this requirement alongside other applicable guidance.

```bash
harness explain checks.suite
harness sync
harness check
```

If sync reports an edited block, inspect `harness sync --diff` before using
`harness sync --repair`. See [repair and formatter protection](docs/native-loading.md#review-and-repair-generated-instructions).

`explain` shows where the rule came from. Commit `.harness/project.md` with the updated files. Whenever the rule changes, edit that source and sync again. Harness writes instructions. Your agent decides when to run commands, and your CI should enforce required checks.

See the [example project](examples/project/.harness/project.md), [rule format](docs/front-matter.md) and [priority rules](docs/composition.md#inputs-and-priority).

## Add private memory and hooks (optional)

Shared instructions work without memory. You can also keep personal instructions in `local/preferences.md` inside your private Harness installation. To register a project and choose which agents get private integrations, close clients that write settings and run the interactive setup from the project root.

```bash
harness setup --dry-run
harness setup
harness doctor --all
```

Registration makes the project available to existing multi-project integrations. Memory stays out of shared files, but recalled context can reach the agent's model provider. Personal recall requires explicit opt-in. Register each Git worktree separately.

[Project boundaries and monorepos](docs/projects.md) · [Memory and privacy](docs/memory.md) · [Hooks and MCP](docs/sessions.md) · [Manage integrations](docs/integrations.md)

## Common tasks

| I want to… | Run |
| --- | --- |
| See which technologies Harness detected | `harness detect` |
| Preview the shared rules without writing files | `harness compose --shared` |
| Find conflicting rules | `harness conflicts` |
| See which generated files need attention | `harness doctor` |
| Check all registered projects | `harness project status` |
| Look for a compatible release | `harness self check --repo xfrr/agent-harness` |

## Contributing

From the Agent Harness checkout, run the same checks used in CI.

```bash
npm ci
npm run validate
npm test
./cli/harness.mjs check --project .
npm run budget
npm run evaluate
./cli/harness.mjs eval run --suite p0
```

The [coding profile](docs/coding-profile.md) defines specialized guidance. The [composition engine](cli/engine.mjs) combines the Core, profile and project rules. [Adapters](adapters/README.md) write the agent files. After changing shared rules, run `./cli/harness.mjs sync --project .` and review the generated changes before submitting a pull request.

[Offline Evals](evaluations/engine/README.md) · [Acceptance cases](evaluations/README.md) · [Distribution evaluations](evaluations/distribution.md) · [Context budgets](docs/context.md) · [Changelog](CHANGELOG.md)
