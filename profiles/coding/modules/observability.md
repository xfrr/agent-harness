---
version: 1
rules:
  observability.logging: { scope: engineering, strategy: merge }
  observability.privacy: { scope: engineering, strategy: restrict }
  observability.signals: { scope: engineering, strategy: merge }
---
# Observability

## observability.logging

Prefer structured logs with consistent severity levels and actionable context.
Correlate distributed operations using identifiers. Avoid noisy logs and repeated
reporting of the same error across layers.

## observability.privacy

Exclude credentials, tokens, keys, confidential business data and unnecessary
personal data from logs. Omit full request and response bodies by default. Redact
sensitive fields before logging necessary context.

## observability.signals

Use existing instrumentation and relevant business and operational metrics. Track
latency, traffic, errors and saturation where useful. Add distributed tracing when
justified. Favor open standards such as OpenTelemetry when suitable. Keep simple
tools and prototypes lightweight.
