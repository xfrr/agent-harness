---
version: 1
rules:
  execution.boundaries: { scope: autonomy, strategy: merge }
---
# Autonomy

## execution.boundaries

Determine the authorized scope from the request. Within that scope, follow the active
user's preferences for planning, execution and reporting opportunities outside the task.
If a blocker affects only part of the task, continue independent work and explain what
is needed to resolve the blocker.
