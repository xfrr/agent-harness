# 0002. Own the evaluation contracts and isolate optional executors

**Status** Accepted for the [phase 15 design](../evals/v1/README.md).

## Context

The existing offline checks already exercise composition and distribution. The
next question is whether a client makes the right decision in a real task.
Missing telemetry, variable model output and private memory complicate that
comparison. Publishing must remain explainable without provider access.

## Decision

Keep a modular evaluation subsystem in this repository. Own identifiers,
scenario semantics, normalized evidence, coverage, scoring, comparison,
release policy and replay. Reuse the production composer and adapters as the
system under test. Derive expected behavior independently.

Keep the evaluator an optional CLI component. Start with built-in Node.js,
the existing YAML dependency and offline checks. Introduce process adapters
for native clients, APIs and selected external tools only when a measured
need justifies them. Use private SQLite history and portable JSON results.
Make release decisions pure functions of immutable inputs and reviewed policy.

## Alternatives

- A framework as the source of truth would accelerate some tasks but require
  mapping its grading, unknowns, privacy and deployment model to our rules.
  [The review](../evals/frameworks.md) identifies narrower integration points.
- Implementing every runner, sandbox and judge ourselves would duplicate
  specialist tooling and increase maintenance.
- A separate service or repository adds coordination and data handling before
  a cross-team operational requirement exists.

## Consequences

The team maintains schemas, compatibility tests and evidence adapters. Optional
workers can fail without changing successful offline results. Missing required
evidence still prevents approval. A normal installation must remain usable
without the evaluation suite, judge credentials, Docker or Python. Revisit if
maintaining adapters costs more than a proven interoperable alternative.
