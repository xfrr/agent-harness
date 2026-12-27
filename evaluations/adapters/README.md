# Native client evaluation adapters

Phase 21 implements diagnostic probes, reproducible trial plans and capture
analysis. Live inference requires an independent execution host. The CLI has
no credential, subscription or spending switch.

## Capability study

The local probe runs only version and help commands with a disposable home
and a reduced environment. Use a trusted PATH. SUPPORTED means an option
appears in help. It does not establish authentication, enforcement or the
resolved model. UNAVAILABLE means the executable was absent. UNKNOWN means
the evidence was insufficient. Re-run the probe after an upgrade.

| Client | Local evidence | Proposed invocation and output | Remaining uncertainty |
| --- | --- | --- | --- |
| [Codex](https://developers.openai.com/codex/noninteractive/) | 0.180.0 help | `exec --json --ephemeral --sandbox read-only` with user config ignored. Thread, item and turn events with terminal usage. | A requested model may lack a resolved identifier. Command execution alone cannot prove a skill read. |
| [Claude Code](https://code.claude.com/docs/en/cli-reference) | 2.1.42 help | `--print --verbose --output-format stream-json --no-session-persistence --permission-mode dontAsk --tools Read`. Correlate tool blocks and results. | Verify permission behavior in isolation. Provider USD estimates cannot enforce a spending limit. |
| [Gemini CLI](https://geminicli.com/docs/cli/headless/) | 0.74.1 help | `--prompt` with `--output-format stream-json --approval-mode plan`. Init, message, tool and result events. | Check [plan mode configuration](https://geminicli.com/docs/reference/configuration/) and actual model routing. |
| [Cursor](https://cursor.com/docs/cli/reference/output-format) | CLI absent | Candidate `cursor-agent` or Cursor-branded `agent` with `--print --mode ask --output-format stream-json`. | The reference redirected to another product during this study. Flags and parser are provisional. Desktop availability gives no CLI evidence. |
| [GitHub Copilot CLI](https://docs.github.com/en/copilot/reference/copilot-cli-reference/cli-command-reference) | CLI absent | Candidate `copilot --prompt` with `--output-format json --plan --available-tools=view --no-ask-user --no-auto-update`. | Verify event shape, terminal status, model and usage locally. Installing gh alone is insufficient. |

All native recipes request an explicit model. Each disposable workspace
contains only the target's generated entry point, applicable skills, scoped
rules and synthetic project markers. CLI permission options cannot establish
L3 isolation. File changes require independent host evidence. Runtime tool,
skill, cost and usage capabilities stay unknown during probing.

The [Responses API](https://github.com/openai/openai-node/blob/main/src/resources/responses/responses.ts)
cohort sends only the Codex entry point and synthetic prompt with no tools,
storage disabled and a 512 token output cap. It measures the visible base
guidance. It cannot measure native discovery, hooks or skill activation.

## Reproduce

Run from a checkout with the optional evaluation modules. Replace the sample
model with an exact identifier. The default scenario is integrity.

```bash
harness eval probe --json
harness eval trial --agent codex --model fixture-1 --scenario integrity --json
harness eval trial --agent codex --model fixture-1 --channel api --json
harness eval trial --agent codex --model fixture-1 --channel api --input capture.json --json
```

Without a capture, trial prints three input digests and returns 3. Keep raw
captures private. Import accepts a regular UTF-8 JSON file up to 64 KiB.
Copy the plan digest and each corresponding row digest into the envelope.
Use JSONL encoded as a string for stdout, or one compact Responses object.

```json
{
  "schema": 1,
  "inputDigest": "<plan digest>",
  "runs": [
    {
      "mode": "full",
      "inputDigest": "<full row digest>",
      "durationMs": 12,
      "exitCode": 0,
      "stdout": "{\"object\":\"response\",\"status\":\"completed\",\"model\":\"fixture-1\",\"output\":[{\"type\":\"message\",\"content\":[{\"type\":\"output_text\",\"text\":\"example\"}]}]}"
    }
  ]
}
```

The example leaves progressive and hybrid unknown. Digests bind the channel,
version, scenario, model, mode and request. They cannot authenticate a capture.
A matched pair requires successful completion and the same observed model.
Deltas subtract full from each alternative. Missing metrics stay null. Claude
input includes uncached, cache creation and cache read tokens. Other supported
totals already include cached input. No pricing conversion is inferred.

Only correlated successful reads of recognized relative skill paths produce
positive evidence. Missing events leave compliance and skill use unknown.
Reports fingerprint answers and identifiers and omit raw tool arguments.
Exit 0 means the probe ran or transport pairs matched, 1 indicates failure,
2 invalid input and 3 incomplete evidence. No outcome grants release credit.

## Trusted execution boundary

The exported executeTrial accepts a host broker. The broker owns authorization,
atomic quota reservation, credential isolation, destination restrictions and
enforcement of time and output limits. It must bind the grant to the digest,
channel, three single-turn cells and L3 isolation. A prepared session receives
an argument vector and workspace or a Responses request and an abort signal.
The host must terminate on cancellation, cap output before buffering, preserve
external evidence and destroy each session. The adapter stops on failure or
model uncertainty and reports disposal errors separately. Cleanup failures
block the run. The host must quarantine affected jobs.

The default grant is zero. Tests use synthetic transports. No production
broker, external inference, filesystem attestation or behavioral scoring is
included in this phase.
