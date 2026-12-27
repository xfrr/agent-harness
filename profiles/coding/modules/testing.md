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

Favor test-first development where useful, particularly for bugs and complex
business logic. Adapt tests to task complexity.

## testing.levels

Use unit tests for isolated logic, integration tests for component boundaries and
contract tests for external agreements. Cover critical flows end to end. Add smoke
and performance checks where justified. Avoid redundant coverage.

## testing.coverage

Respect project coverage thresholds. Use coverage reports to find gaps in critical
behavior and scenarios. Review assertion quality alongside percentages.

## testing.regression

Where feasible, reproduce the bug with a failing test before editing. Confirm it
passes after the fix. Look for related defects and flag those outside scope.

## testing.doubles

Prefer fast, isolated, deterministic real implementations. Use test doubles at
external, expensive or unpredictable boundaries. Avoid mocking internals. Use
ephemeral environments or containers for realistic integration tests when
warranted.

## testing.design

Test observable behavior with independent, deterministic cases. Name each scenario
and expected result. Focus each test on one responsibility. Use Arrange-Act-Assert
or Given-When-Then and keep test logic simple.

## testing.scenarios

Select relevant success, boundary, invalid input, error, empty, null and numeric
limit cases. Consider concurrency, races, idempotency, partial failures, timeouts,
unavailable dependencies and access controls.

## testing.legacy

Characterize important untested behavior before changes. Improve affected coverage
incrementally and report remaining risks.

## testing.execution

Start with fast checks. Run the full suite when feasible or impact is significant.
Include applicable lint, formatting, type checks, static analysis, builds and
manual checks.

## testing.baseline

Determine whether failures predate the change. Report existing failures and their
impact. Fix only in-scope issues. Never weaken or disable checks just to make them
pass.

## testing.flakiness

Investigate intermittent failures and report them even after a successful retry.
Control clocks, randomness and shared state. Avoid arbitrary sleeps and test order
dependencies.

## testing.completion

Verify acceptance criteria and update tests. Inspect the final diff for secrets,
temporary files and unrelated changes. Identify blockers and unmet requirements.
