# Native instruction adapters

See [progressive native loading](../docs/native-loading.md) for opt-in skills, path rules and cleanup.

Use the CLI from the harness checkout. The commands below target an existing consumer
directory. Initialization is optional and creates a missing .harness/config.yaml
with the coding profile. Existing configuration is preserved.

```sh
./cli/harness.mjs init --project /path/to/repo
./cli/harness.mjs sync --project /path/to/repo --dry-run
./cli/harness.mjs sync --project /path/to/repo
./cli/harness.mjs check --project /path/to/repo
./cli/harness.mjs doctor --project /path/to/repo --agent claude
```

Project sync always calls the shared composer. It ignores local preferences, tasks
and temporary profile switches. Select one agent with --agent or omit it for all.
Codex and Cursor share one file. Updating it affects both. Existing notes outside
managed blocks remain intact. Review them for private content before committing.
Sync checks destinations before writing. A modified block stops the operation.
Back up edits, move deliberate changes into sources or outside the block, then
remove the affected block and both markers before resyncing. Writes across files
are sequential and have no transactional rollback.

| Agent | Project | Personal destination |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/guides/agents-md/) | AGENTS.md | ~/.codex/AGENTS.md |
| [Claude Code](https://code.claude.com/docs/en/memory) | CLAUDE.md | ~/.claude/CLAUDE.md |
| [Gemini CLI](https://geminicli.com/docs/cli/gemini-md/) | GEMINI.md | ~/.gemini/GEMINI.md |
| [Cursor](https://cursor.com/docs/context/rules) | AGENTS.md | User Rules in settings |
| [Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions) | .github/copilot-instructions.md | ~/.copilot/copilot-instructions.md |

## Personal installation

Personal sync reads only local/preferences.md. These settings apply across projects.
Give one agent explicitly. Review your settings before installation. Use a private
terminal for export. Never redirect personal output to shared files.

```sh
./cli/harness.mjs sync --user --agent codex --dry-run
./cli/harness.mjs sync --user --agent codex
./cli/harness.mjs doctor --user --agent codex
./cli/harness.mjs export --user --agent cursor
```

Paste the Cursor export into User Rules. For [GitHub.com personal instructions](https://docs.github.com/en/copilot/how-tos/configure-custom-instructions/add-personal-instructions),
review the copilot export and enter it manually. CLI settings do not install web or
IDE preferences. No command edits application databases or remote accounts.

CODEX_HOME, CLAUDE_CONFIG_DIR and COPILOT_HOME replace their respective directories.
[GEMINI_CLI_HOME](https://geminicli.com/docs/cli/enterprise/) replaces the parent of
.gemini. Use absolute paths. New personal files use mode 0600. Existing permissions
are retained. Do not select shared directories or synced dotfiles as personal targets.
Personal sync rejects detected Git worktrees. Claude.local.md is deliberately avoided
because it would place user settings in a project checkout.

## Verification boundaries

Doctor reports file drift and detects nonempty Codex AGENTS.override.md files at
the selected destination. Check and doctor return 0 for current files, 1 for drift
and 2 for errors. They cannot verify actual client loading, custom filenames,
nested overrides, context limits or instruction precedence. Restart clients and
inspect their loaded instructions. Some clients, including Copilot CLI, may read
multiple file formats and repeat rules. Select one adapter where appropriate.
Native clients control how personal and project files interact. For the harness's
exact resolved session, inspect compose --private separately.

## Private lifecycle adapters

[Session configuration](../docs/sessions.md) is generated separately from
native instruction files. Keep it in a trusted, private client profile.
