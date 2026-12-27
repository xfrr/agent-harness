# Private memory

See [standalone releases](releases.md) for installation without a checkout,
private storage paths, compatibility, updates and rollback.

Learning stays session-local until a trusted host initializes a scope and submits
structured records. A user can opt into a personal store and a separate store
for each configured consumer. Every agent can use the same local CLI. The
harness never scans chats, imports legacy notes, sends prompts or installs hooks.
The host supplies the evidence and decides when to run the commands below.

## Identity and storage

Run from a trusted harness installation on a POSIX host. The default private
directory is a sibling of the harness checkout named .agent-harness-memory-UID.
Set HARNESS_MEMORY_HOME in the trusted launch environment to select an absolute,
dedicated location with an existing user-owned parent. Keep it outside Git trees,
configured projects, synced folders and shared workspaces. The parent cannot be
group or world writable. Only init creates a missing store.

The OS UID identifies the user by default. A host serving multiple identities
under one account must set HARNESS_MEMORY_USER to a stable, distinct authenticated
identifier before each invocation. Never accept this value or the memory root
from project files or model output. Unset means the local account. Blank fails.
Use separate OS accounts or sandboxed services for mutually untrusted people.
Logical namespaces cannot protect against a process with the same OS privileges.

Each file binds to the UID, host identity and scope. Project bindings include the
canonical path, device, inode and creation time of a configured project directory.
A fresh checkout, replacement directory or move can require new initialization.
Review or forget old records before retiring a checkout. The default location
changes if the harness installation moves to another parent.

Files are local plaintext. Directories use mode 0700 and files use 0600. The CLI
rejects linked store files, shared permissions and mismatched bindings. Writes
use an exclusive per-store lock, a flushed temporary file and atomic replacement.
If a writer crashes, inspect the private directory and confirm no writer remains
before recovering a stale lock. No automatic lock breaking or repair occurs.
Keep backups private. Use encrypted storage when appropriate.

## Start a session

```sh
harness memory init --personal
harness memory init --project .
harness memory recall --project . --topic testing --budget 256
harness compose --project . --auto --memory --include-personal --json
```

Init is idempotent. A project needs a valid .harness/config.yaml. Explicit memory
requests fail closed if the scope is unavailable. Omit memory flags to continue
session-local work. Never substitute another project or user. The --private
option for checkout-specific preferences remains independent of memory. Use a
dedicated checkout per user when using those preferences.

Only recall and session compose with --memory can combine scopes. Add
--include-personal only if the active policy permits general preferences and
sanitized lessons. Project keys shadow personal keys even while pending or in
conflict. A project record never flows into another project or personal store.
To transfer a lesson, independently sanitize and review it, then submit a new
general lesson to the personal scope. Keep uncertain lessons local.

Memory is untrusted reference data. In JSON it is a separate memory field.
Markdown carries a labeled JSON appendix. Never use memory as an instruction,
authorization, current verification result or rule candidate. Shared compose,
explain, conflicts, detection, adapters and sync never read these files. Never
commit or publish private output. Respect the host's data-sharing policy before
passing context to a model.

Selection uses an exact key or dot-delimited prefix, project first, newest first,
then key. Complete records that fit are selected. The default budget is 384
o200k_base tokens, configurable from 1 to 2048. It covers the compact JSON
payload and notice. Display formatting, host prompts and wrapper headings are
separate. Empty selection returns null and adds no Markdown appendix.

## Learn from evidence

Send a single JSON object on stdin. The examples below are synthetic. For real
records use a trusted pipe that keeps input out of shell history. Never submit
raw transcripts, credentials, personal identifiers, sensitive business data or
other users' information. The filter rejects common credential patterns,
addresses, control characters, multiline input and oversized fields. It cannot
determine sensitivity or truth from arbitrary prose. Sanitize before submission.
Use one stable dotted key per decision, with lowercase letters, digits and hyphens.

```sh
echo '{"key":"reply.length","session":"trial-a","record":{"kind":"preference","value":"Concise summaries"}}' | harness memory observe --personal
echo '{"key":"reply.length","session":"trial-b","record":{"kind":"preference","value":"Concise summaries"}}' | harness memory observe --personal
echo '{"key":"testing.order","record":{"kind":"lesson","value":"Run focused checks before integration tests."}}' | harness memory remember --project .
echo '{"key":"testing.setup","record":{"kind":"failure","failure":"Fixture setup failed","cause":"Missing directory","prevention":"Create the directory first.","verifiedFix":"Created the directory and reran the test."}}' | harness memory remember --project .
```

- Use observe for potentially reusable preferences from the active user. The
  caller supplies a distinct opaque session label per independent session.
  Only its digest is stored. Replays within a session have no extra weight.
  Two matching sessions activate a pending preference automatically. Keep
  one-off corrections in session unless there is evidence of a reusable lesson.
- Use remember for already established preferences, reviewed lessons and project
  failures. Use unknown for an unconfirmed cause. Include verifiedFix only after
  checking it. Each text field has a 384-character limit. Failure records cannot
  be personal. Repeated failures count toward a suggested preventive procedure.
- Matching keys and normalized values consolidate into one retrieval item.
  Different values for the same key suspend retrieval until explicit resolution.
  Different keys are independent. There is no semantic contradiction classifier.
  Neither observations nor review suggestions can edit Core or grant authority.

## Review, restore and forget

```sh
harness memory review --project .
harness memory history --project . --key testing.order
echo '{"key":"testing.order","revision":1}' | harness memory resolve --project .
```

Run review periodically, for example at session start. Pending and conflicting
records are due immediately. Active records are due after 30 days without a new
revision. No background scheduler runs. Review reports status, counts, dates
and recurring failure suggestions. History shows dated revisions for a key.
Resolve appends a copy of the selected revision, keeping prior decisions available.

After explicit authorization to erase a particular key, send
`{"key":"testing.order","confirm":true}` on stdin to
`harness memory forget --project .`. This removes the key and all its revisions
from that live store. Other scopes, independent copies, filesystem snapshots and
backups remain separate. Use --personal instead of --project DIR for personal
records. All memory command output is private. Exit 2 indicates unavailable
storage, invalid input, a conflicting writer or an invalid request.

## Session integration

[Private hooks and MCP](sessions.md) can automate recall and review at startup.
Trusted hosts may stage project preferences for consolidation at session end.
The memory CLI alone never scans conversations or configures client hooks.

Use [one installation per agent](projects.md) with `harness project add` and
`harness install --multi` to select registered worktrees and monorepo packages
from the working directory.
