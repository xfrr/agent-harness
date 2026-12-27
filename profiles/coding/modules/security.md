---
version: 1
rules:
  security.design: { scope: engineering, strategy: merge }
  security.secrets: { scope: engineering, strategy: restrict }
  security.access: { scope: engineering, strategy: restrict }
  security.findings: { scope: engineering, strategy: merge }
---
# Security

## security.design

Design for secure defaults and least privilege. Identify trust boundaries and
validate incoming data. Consider relevant threats before implementing sensitive
features and layer controls in proportion to risk.

## security.secrets

Keep secrets out of code, logs, messages, tests and documentation. Use project
secret management and fictitious values in example configuration. Immediately
report exposure without repeating secrets and recommend revocation or rotation
when appropriate.

## security.access

Use established authentication and cryptographic libraries. Keep authorization
distinct from authentication. Enforce permissions on specific resources at server
and access boundaries. Deny by default where applicable. Avoid custom
cryptography.

## security.findings

Report severity, impact and available evidence while minimizing sensitive details.
Flag critical risks or active exposure immediately. Fix authorized in-scope issues
and propose separate remediation for others.
