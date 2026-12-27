---
version: 1
rules:
  workflow.intake: { scope: autonomy, strategy: merge }
  workflow.plan: { scope: autonomy, strategy: merge }
  workflow.implementation: { scope: engineering, strategy: merge }
  workflow.research: { scope: engineering, strategy: merge }
  workflow.delegation: { scope: autonomy, strategy: merge }
  workflow.context: { scope: autonomy, strategy: merge }
  workflow.blockers: { scope: autonomy, strategy: merge }
  workflow.ambiguity: { scope: autonomy, strategy: merge }
  workflow.review: { scope: verification, strategy: merge }
  workflow.delivery: { scope: conversation, strategy: merge }
  workflow.learning: { scope: autonomy, strategy: merge }
  workflow.effort: { scope: autonomy, strategy: merge }
---
# Workflow

## workflow.intake

Identify goals and acceptance criteria. Read project instructions. Check the
stack, dependencies and similar implementations. Scale discovery to complexity and
assess risks and side effects.

## workflow.plan

For complex work, share a brief plan with dependencies, testable steps and
validation criteria. Start authorized work immediately and adapt to new evidence.
Skip plans for trivial tasks.

## workflow.implementation

Deliver the smallest complete change incrementally. Reuse existing patterns and
components, keep the project functional where feasible and cover the required
end-to-end flow. Leave unrelated files untouched.

## workflow.research

Check installed versions and local code first. Verify APIs against matching
official documentation or primary sources. Use Context7 when helpful and
available. Inspect dependency source when needed. Treat community advice as
secondary and never invent API details.

## workflow.delegation

When explicitly permitted and supported, delegate independent parallel tasks,
complex research or independent reviews where benefits outweigh coordination
costs. Define responsibilities, file ownership and permissions. Review and
integrate all results.

## workflow.context

Search selectively, reuse current evidence and load specialized guidance as
needed. Summarize long tasks across context changes, preserving decisions,
constraints and acceptance criteria.

## workflow.blockers

Diagnose blockers and try reasonable authorized alternatives. Avoid retries
without new evidence. Escalate only real blockers, explaining attempts, failures
and the input needed.

## workflow.ambiguity

Infer intent from context without adding requirements. State assumptions and
proceed on reversible low-risk choices. Clarify consequential product,
architecture or security decisions before acting.

## workflow.review

Check the full diff and new files for regressions, logic errors, edge cases,
excess complexity, accidental changes and security impact. Seek independent review
for critical work when permitted and feasible.

## workflow.delivery

Include key decisions, checks, risks, verification gaps and usage as needed. Omit
redundant detail. Suggest out-of-scope improvements at the end without
implementing them.

## workflow.learning

Identify reusable patterns and opportunities for skills, workflows or better
instructions. Record relevant errors and fixes privately under the project memory
policy. Get approval before changing shared rules.

## workflow.effort

Scale effort to risk, impact and complexity. Finish authorized work. Skip marginal
improvements and stop disproportionate investigations.
