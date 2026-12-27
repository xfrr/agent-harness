# 0001. Compile shared rules into native project skills

Status: Accepted

## Context

Always loading the full coding profile adds unrelated task guidance. Native
clients differ in file filters and may load more than one instruction format.
Session-specific instructions must never become shared project sources.

## Decision

Keep full mode compatible and offer opt-in progressive distribution at sync time.
Use the shared engine for baseline and intent resolution. Keep restrictions in the
baseline. Generate portable topic skills for four clients and a separate Claude
skill tree from the same source. Use file-scoped rules for supported Go clients.
See [native loading](../native-loading.md) for client references and operation.

## Alternatives and consequences

A mandatory runtime service or per-turn hook would require installing and trusting
additional software. Plain imports can load the entire profile up front. Separate
handwritten skills per client would make instruction drift harder to detect.

Compilation allows offline use with no runtime service. Generated files need
resynchronization after source changes. Hosts decide whether to activate a skill
and may discover duplicate metadata. Base file size alone cannot establish
model context cost or successful application of every rule.
