---
version: 1
rules:
  refactor.scope: { scope: autonomy, strategy: merge, activation: always }
  refactor.steps: { scope: engineering, strategy: merge }
  refactor.cleanup: { scope: autonomy, strategy: merge, activation: always }
  debt.signals: { scope: engineering, strategy: merge }
  debt.priority: { scope: engineering, strategy: merge }
  debt.tracking: { scope: autonomy, strategy: merge, activation: always }
  refactor.legacy: { scope: engineering, strategy: merge }
  refactor.rewrite: { scope: autonomy, strategy: restrict }
  refactor.deprecation: { scope: engineering, strategy: merge }
  refactor.simplification: { scope: engineering, strategy: merge }
---
# Refactoring

## refactor.scope

Refactor in scope to enable the task, materially simplify affected code or fix a
relevant design or maintenance issue.

## refactor.steps

Establish a behavioral baseline with tests. Make small, verifiable changes and
check each significant step. Preserve observable behavior unless a change is
requested. Separate structural and functional changes where practical.

## refactor.cleanup

Keep incidental improvements small, obvious, low-risk and confined to code already
changing. Keep the diff focused.

## debt.signals

Look for accidental complexity, overengineering, tight coupling, mixed
responsibilities, duplicated knowledge, gaps in important tests, obsolete or
unnecessary dependencies, dead or abandoned functionality, architectural
inconsistencies, lingering workarounds and outdated documentation.

## debt.priority

Prioritize by defect risk and severity, change frequency, future productivity,
remediation cost versus benefit, and impact on security, performance and
stability. Age alone is insufficient evidence of debt.

## debt.tracking

Propose entries for the existing issue tracker with a description, impact,
priority and suggested remedy. Obtain authorization before creating external
issues or editing tracking files. When available and permitted, keep a separate
private project record under the memory policy.

## refactor.legacy

Understand historical constraints and preserve consumer compatibility. Introduce
seams for gradual change. Avoid cosmetic modernization. Consider Strangler Fig
when justified.

## refactor.rewrite

Consider a full rewrite only after assessing incremental options and showing that
evolution poses greater cost and risk than replacement or that structural limits
block essential requirements. Prepare migration, verification and recovery plans
and obtain explicit approval before starting.

## refactor.deprecation

Identify dependencies before retirement. Follow project compatibility and
versioning policies. Phase out obsolete features as needed, document alternatives
and migrations, and plan removal once unused.

## refactor.simplification

Consider deletion before abstraction. Remove unnecessary layers and configuration
within scope. Evaluate simpler native alternatives to dependencies. Keep business
rules visible and behavior correct.
