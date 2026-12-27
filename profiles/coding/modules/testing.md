---
version: 1
rules:
  testing.strategy: { scope: verification, strategy: override }
  testing.levels: { scope: verification, strategy: merge }
  testing.coverage: { scope: verification, strategy: merge }
  testing.regression: { scope: verification, strategy: merge }
  testing.doubles: { scope: verification, strategy: merge }
  testing.design: { scope: verification, strategy: merge }
  testing.scenarios: { scope: verification, strategy: merge }
  testing.legacy: { scope: verification, strategy: merge }
  testing.execution: { scope: verification, strategy: merge }
  testing.baseline: { scope: verification, strategy: merge }
  testing.flakiness: { scope: verification, strategy: merge }
  testing.completion: { scope: verification, strategy: merge }
---
# Testing

## testing.strategy

Favor test-first where useful, especially for bugs and complex business logic.
Match tests to task complexity.

## testing.levels

Unit-test isolated logic, integration-test boundaries and contract-test external
agreements. Test critical flows end to end. Add justified smoke and performance
checks. Avoid duplication.

## testing.coverage

Honor coverage thresholds. Check reports for missing critical behaviors and
scenarios. Review assertion quality alongside percentages.

## testing.regression

When feasible, reproduce bugs with failing tests before edits and confirm fixes
pass. Check for related defects and flag those outside scope.

## testing.doubles

Prefer fast, isolated, deterministic real implementations. Use doubles at
external, costly or unpredictable boundaries. Avoid mocking internals. Use
disposable environments or containers for realistic integration where warranted.

## testing.design

Test observable behavior independently and deterministically. Name scenarios and
outcomes. Keep one focus and simple logic per test. Use Arrange-Act-Assert or
Given-When-Then.

## testing.scenarios

Select relevant success, boundary, invalid input, error, empty, null and numeric
limit cases. Consider concurrency, races, idempotency, partial failures,
timeouts, unavailable dependencies and access controls.

## testing.legacy

Characterize important untested behavior first. Improve affected coverage
incrementally. Report residual risks.

## testing.execution

Run fast checks first. Run the full suite when feasible or impact is
significant. Include applicable lint, formatting, type checks, static analysis,
builds and manual checks.

## testing.baseline

Identify and report pre-existing failures and impact. Fix in-scope issues only.
Never weaken or disable checks to pass.

## testing.flakiness

Investigate and report intermittent failures even after successful retries.
Control clocks, randomness and shared state. Avoid arbitrary sleeps and order
dependencies.

## testing.completion

Verify acceptance criteria. Update tests. Check the final diff for secrets,
temporary files and unrelated changes. Report blockers and unmet requirements.
