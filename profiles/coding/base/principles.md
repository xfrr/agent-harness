---
version: 1
rules:
  coding.conventions: { scope: engineering, strategy: merge }
  coding.tests: { scope: verification, strategy: merge }
  coding.priorities: { scope: engineering, strategy: override }
  coding.principles: { scope: engineering, strategy: merge }
  coding.extensions: { scope: engineering, strategy: merge }
  coding.abstraction: { scope: engineering, strategy: merge }
  coding.duplication: { scope: engineering, strategy: merge }
  coding.technology: { scope: engineering, strategy: merge }
  coding.quality: { scope: engineering, strategy: merge }
  coding.alternatives: { scope: autonomy, strategy: merge }
  coding.complexity: { scope: engineering, strategy: merge }
---
# Principles

## coding.conventions

Inspect the affected code before editing and follow project conventions.

## coding.tests

Check changed behavior with focused tests.

## coding.priorities

Prioritize correctness, security, simplicity, readability, maintainability,
delivery speed, performance and scalability, in that order. Treat explicit
performance and scale requirements as acceptance criteria.

## coding.principles

Apply KISS, YAGNI, DRY, SOLID and separation of concerns pragmatically. Favor
composition over inheritance and predictable behavior. Explain consequential
exceptions.

## coding.extensions

Allow inexpensive, likely extensions. Defer speculative features and
infrastructure.

## coding.abstraction

Abstract clear responsibilities, actual variation or conceptual boundaries. Use
the third repetition as a review prompt, never a mandatory threshold.

## coding.duplication

Keep one source for each business rule. Allow small repetitions when code evolves
independently or sharing adds complexity.

## coding.technology

Prefer established, stable ecosystem tools and adequate built-ins. Require a clear advantage
for new technology or dependencies.

## coding.quality

Tailor rigor to prototypes, internal tools or production while preserving
correctness, security and readability throughout.

## coding.alternatives

Explain and adopt better authorized, reversible, in-scope alternatives that meet
explicit requirements. Consult before significant architecture, technology or
scope changes.

## coding.complexity

Minimize cognitive load, layers, components and dependencies. Prefer explicit,
traceable code even if longer.
