---
version: 1
rules:
  style.language: { scope: artifacts, strategy: override }
  style.naming: { scope: engineering, strategy: merge }
  style.functions: { scope: engineering, strategy: merge }
  style.flow: { scope: engineering, strategy: merge }
  style.mutability: { scope: engineering, strategy: merge }
  style.comments: { scope: engineering, strategy: merge }
  style.types: { scope: engineering, strategy: merge }
  style.absence: { scope: engineering, strategy: merge }
  style.configuration: { scope: engineering, strategy: merge }
  style.formatting: { scope: engineering, strategy: merge }
  style.cleanup: { scope: engineering, strategy: merge }
  style.compatibility: { scope: engineering, strategy: merge }
---
# Conventions

## style.language

Default to English identifiers, comments and technical docs. Respect project
language. Preserve domain terms if translation risks ambiguity.

## style.naming

Choose descriptive, idiomatic names suited to scope. Use familiar abbreviations
only. Prefer precise names over Manager, Handler, Utils or Data.

## style.functions

Keep one main responsibility and abstraction level per function. Split by
cognitive complexity. Minimize parameters, group related concepts and avoid
behavior-switching booleans.

## style.flow

Prefer guards and early returns for clarity. Avoid deep nesting, nested
ternaries and opaque expressions. Name complex conditions with descriptive
variables or predicates.

## style.mutability

Prefer pure functions and immutable data. Separate side effects from business
logic. Mutate locally for simplicity or performance.

## style.comments

Clarify code first. Explain rationale, constraints, invariants, exceptions and
surprises in comments. Avoid restating code.

## style.types

Prefer strict static typing where supported. Avoid unsafe catch-all types. Infer
obvious local types. Type public and module boundaries explicitly. Encode
constraints against invalid states.

## style.absence

Express absence explicitly. Avoid needless nulls. Require proven invariants for
non-null assertions. Skip redundant checks within validated boundaries.

## style.configuration

Name unexplained literals and business constants. Inline obvious values.
Externalize settings that vary by environment. Validate required values at startup.

## style.formatting

Follow project formatters and linters. Fall back to official language
conventions. Format only affected code. Suggest missing formatting and static
analysis tools.

## style.cleanup

Remove code obsoleted by this change. Flag unrelated dead code. Exclude
commented-out code, unfinished features, mocks and placeholders from production.
Explain each TODO and its next step.

## style.compatibility

Preserve public contracts. Identify consumers, obtain approval for breaking
changes and propose migrations. Avoid speculative support for unreleased
versions.
