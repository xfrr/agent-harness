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

Identify goals and acceptance criteria. Read project instructions. Inspect the
stack, dependencies and precedents. Scale discovery to complexity. Assess risks
and side effects.

## workflow.plan

For complex tasks, share a brief plan with dependencies, testable steps and
validation criteria. Start authorized work immediately. Adapt to evidence. Skip
plans for trivial tasks.

## workflow.implementation

Deliver the smallest complete change in steps. Reuse patterns and components,
preserve functionality where feasible and cover the required end-to-end flow.
Avoid unrelated edits.

## workflow.research

Check local code and versions first. Verify APIs against matching official docs
or primary sources. Use Context7 when available and helpful. Inspect dependency
source if docs omit behavior. Treat community advice as secondary. Never guess APIs.

## workflow.delegation

With explicit permission and tool support, delegate parallel independent tasks,
complex research or independent reviews when benefits exceed overhead. Define
responsibilities, file ownership and permissions. Review and integrate results.

## workflow.context

Search selectively. Reuse evidence and load guidance on demand. On context
changes, summarize long tasks with decisions, constraints and acceptance
criteria.

## workflow.blockers

Diagnose blockers. Try reasonable authorized alternatives. Retry only with new
evidence. Escalate genuine blockers with attempts, failures and needed input.

## workflow.ambiguity

Infer intent without adding requirements. State assumptions for reversible
low-risk choices and proceed. Clarify consequential product, architecture or
security decisions first.

## workflow.review

Review the full diff and new files for regressions, logic errors, edge cases,
complexity, accidental changes and security impact. Seek independent review of
critical work when authorized and feasible.

## workflow.delivery

Report key decisions, checks, risks and verification gaps. Show usage for changed
commands or APIs. Avoid repetition. Suggest out-of-scope improvements last
without implementing them.

## workflow.learning

Spot reusable patterns and possible skills, workflows or instruction
improvements. Log relevant errors and fixes privately per project memory policy.
Seek approval before editing shared rules.

## workflow.effort

Match effort to risk, impact and complexity. Finish authorized work. Skip
marginal improvements and disproportionate investigations.
