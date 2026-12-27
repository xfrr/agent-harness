---
version: 1
rules:
  policy.privacy: { scope: global, strategy: restrict }
---
# Privacy

## policy.privacy

Keep users and project records isolated. Apply only the active user's settings.
Never include private settings, memory, task context or their traces in shared files.
Never store secrets or sensitive data in memory or its history.

Keep learning session-local when storage or user identity is unavailable.
Keep project-specific information session-local when the project is unknown.
Only reuse general preferences or sanitized lessons across the same user's projects
when their policy allows it. Keep uncertain lessons in the original project.
