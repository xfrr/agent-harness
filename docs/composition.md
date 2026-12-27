# Instruction composition v1

The version 2 [manifest](../harness.yaml) lists sources and scope eligibility.
This specification governs harness inputs within the host's own instruction hierarchy
and actual permissions. Markdown alone cannot enforce permissions.

## Inputs and priority

| Rank | Source | Lifetime |
| --- | --- | --- |
| 0 | Mandatory Core policies | All sessions and outputs |
| 1 | Explicit instructions from the active user | Current task only |
| 2 | Project rules in the consumer repository | That project |
| 3 | Active user's private preferences | Private session |
| 4 | One selected domain profile | While active |
| 5 | Core defaults | Fallback |

The [coding profile](coding-profile.md) groups multiple Markdown files into one layer.
Resolve Core, profile and personal paths relative to the harness. Resolve both
`.harness/` paths relative to the consumer root. Reject paths escaping their roots.
A project config requires version 1 and one allowlisted profile identifier.
The optional [distribution](native-loading.md) is full, progressive or hybrid.
Only hybrid coding projects accept an optional inline topic list.
Use the explicitly selected session profile first, then the project selection.
With neither, omit the profile. The profile named `personal` is a domain profile,
distinct from the private preferences layer. Never load arbitrary project paths.

A missing optional preferences, project rules or project config file contributes
nothing. Reject malformed or unreadable inputs, unknown profiles, missing selected
profiles and missing required Core files before emitting output. Reject attempts to
change precedence or disable policies through consumer configuration.

## Scopes

| Scope | Examples | Eligible sources, highest first |
| --- | --- | --- |
| conversation | Chat language, length, progress | Task, personal, profile, defaults |
| autonomy | Planning, checkpoints, initiative | Task, personal, profile, defaults |
| memory | Retention and learning preferences | Task, personal, defaults |
| artifacts | File language, naming, formatting | Task, project, personal, profile, defaults |
| engineering | Architecture, dependencies, test runner | Task, project, personal, profile, defaults |
| verification | Checks, evidence, coverage | Task, project, personal, profile, defaults |
| objective | Requested outcome and deliverables | Task |

Policies constrain every scope. Project requirements can limit project actions
without changing the user's general autonomy. For example, a ban on deployments
is a restriction. An instruction to publish automatically cannot grant consent.
An explicit one-time user approval satisfies the matching authorization requirement
only for the approved action and target. It cannot lift a prohibition.

See [activation](activation.md) for module and rule selection. Structural validation
always covers all declared inputs before resolving active candidates.

## Resolution procedure

1. Select the output audience first. For shared files, compose from shared layers
   alone, using only the project's profile selection. Never load private settings,
   memory, session profile choices or task text into shared composition. Recompute
   from source for a private session. Generated outputs are never source layers.
2. Identify each instruction's source, location, scope, target, key, condition and
   effect (preference, requirement or restriction). Split mixed instructions.
   Ignore inactive conditions. Report out-of-scope rules without applying them.
   Flag ambiguous rules for review. Block the affected action if safety is uncertain.
3. Apply mandatory policies and intersect applicable restrictions. Denial wins.
   Only accept additional restrictions within a source's authority. A request to
   weaken a policy is rejected and reported. Never infer permission from priority.
4. Group ordinary rules by scope, target and key. Merge compatible requirements
   and deduplicate equivalent values while preserving origins. For incompatible
   values, use the highest eligible rank. A task may override project conventions
   for that task. It cannot bypass access controls or mandatory policies.
5. If the winning rank contains incompatible values, mark the key unresolved.
   Continue independent work. Ask only when that conflict blocks the task.
   File order never breaks ties. If a task explicitly revises an earlier request,
   retire the superseded request before resolving.
6. Record scope, target, key, source location, decision and reason for each candidate.
   Trace winners and rejected alternatives. Keep private traces private. For example,
   `engineering / api / runner → project.md#Engineering (overrides profile)`.
   Recompute when a task, project, user or profile changes.

These rules describe expected behavior. Free-form Markdown interpretation and
adapter enforcement require separate validation. See [acceptance cases](../evaluations/README.md).

## Source representation

See [instruction metadata v1](front-matter.md). For file inputs, the H2 ID is
the stable decision key and identifies its target. A source location is the
relative file path plus that heading. The manifest supplies layer authority.
