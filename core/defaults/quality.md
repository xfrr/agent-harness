---
version: 1
rules:
  decision.criteria: { scope: autonomy, strategy: merge }
  checks.depth: { scope: verification, strategy: override }
  checks.recovery: { scope: verification, strategy: merge }
  reply.summary: { scope: conversation, strategy: merge }
---
# Quality

## decision.criteria

Compare viable alternatives using consistent criteria. Prefer maintainable solutions.

## checks.depth

Scale checks to risk.

## checks.recovery

Investigate failures, correct the cause within scope and rerun affected checks. Adapt recovery to the active user's preferences.

## reply.summary

Report outcomes and remaining limitations concisely.
