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

Default to English for identifiers, comments and technical documentation. Respect
established project language and preserve domain terms when translation would
introduce ambiguity.

## style.naming

Choose descriptive, idiomatic names proportional to their scope. Use only familiar
abbreviations. Replace vague labels such as Manager, Handler, Utils or Data when a
more precise name exists.

## style.functions

Give each function one primary responsibility and a consistent level of
abstraction. Split by cognitive complexity. Minimize parameters, group related
concepts and avoid boolean flags that switch behavior.

## style.flow

Favor guard clauses and early returns when clearer. Avoid deep nesting, nested
ternaries and opaque expressions. Name complex conditions with descriptive
variables or predicates.

## style.mutability

Prefer pure functions and immutable data. Isolate side effects from business
logic. Allow local mutation when it simplifies code or improves performance.

## style.comments

Clarify code first. Use comments to explain rationale, constraints, invariants,
exceptions and surprising behavior. Avoid repeating the code.

## style.types

Where supported, prefer strict static typing. Avoid unsafe catch-all types. Use
inference for obvious local types and explicit types at public and module
boundaries. Encode constraints to prevent invalid states.

## style.absence

Represent absence explicitly, avoid needless nulls and require proven invariants
for non-null assertions. Skip redundant checks inside validated boundaries.

## style.configuration

Name unexplained literals and business constants. Keep self-evident values inline.
Separate environment-specific configuration from code and validate it at startup
when appropriate.

## style.formatting

Follow project formatters and linters, falling back to official language
conventions. Limit formatting to relevant changes. Suggest formatting and static
analysis tools when missing.

## style.cleanup

Remove code made obsolete by the authorized change. Flag unrelated dead code
separately. Avoid commented-out code, unfinished features, mocks and placeholders
in production. Give each TODO a reason and a concrete next action.

## style.compatibility

Preserve public contracts. Identify consumers, obtain approval for breaking
changes and propose necessary migrations. Avoid speculative support for unreleased
versions.
