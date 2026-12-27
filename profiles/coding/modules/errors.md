---
version: 1
rules:
  errors.handling: { scope: engineering, strategy: merge }
  errors.representation: { scope: engineering, strategy: merge }
  errors.propagation: { scope: engineering, strategy: merge }
  errors.retries: { scope: engineering, strategy: merge }
  errors.resilience: { scope: engineering, strategy: merge }
  errors.public: { scope: engineering, strategy: merge }
  errors.consistency: { scope: engineering, strategy: merge }
  errors.diagnosis: { scope: verification, strategy: merge }
---
# Errors

## errors.handling

Distinguish expected business failures, technical failures and programming
defects. Fail fast on invalid states. Recover only through a defined, safe path.
Never silently swallow failures.

## errors.representation

Follow language and project idioms. Prefer explicit results for expected failures
and exceptions for unexpected ones where appropriate. Use typed errors for
programmatic distinctions and keep hierarchies simple.

## errors.propagation

Preserve causes, add useful context and translate infrastructure errors at
application boundaries. Avoid empty catch-and-rethrow blocks.

## errors.retries

Retry only transient failures when repetition is safe. Bound attempts and time,
use exponential backoff with jitter where appropriate, avoid stacked retries and
respect overall deadlines and cancellation.

## errors.resilience

Set explicit timeouts for external calls. Design repeatable operations for
idempotency. Release resources on failure and cancellation. Degrade gracefully
only when correctness holds. Introduce circuit breakers for demonstrated needs.

## errors.public

Provide clear, actionable user messages and consistent response formats. Use
stable codes for machine consumers and RFC 9457 Problem Details where suitable for
HTTP APIs. Keep stack traces and technical diagnostics internal.

## errors.consistency

Use short transactions where atomicity matters. Keep slow external calls outside
database transactions. Prevent inconsistent partial states. Consider compensation
across systems and a transactional outbox when coordinating writes with event
publication.

## errors.diagnosis

Gather evidence, test hypotheses and isolate failures with minimal reproductions
when helpful. Justify changing multiple variables together. Remove temporary
diagnostics and document significant or recurring causes.
