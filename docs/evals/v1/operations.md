# Operating and release policy

Part of [Evals 1.0.0](README.md). These are rollout targets. Existing offline
checks remain active. Nothing in this policy enables a scheduler, authorizes
quota consumption or sends data to providers.

## Execution matrix

| Check | Local | PR | Nightly | Release |
| --- | --- | --- | --- | --- |
| Schemas, composition, restrictions, coverage, context | Always | Always | Always | Always |
| Deterministic scenarios | Subset | Full | Full | Full |
| Mutation testing | Optional | Targeted | Full | Full |
| Live agents and semantic judges | Optional | Targeted | Full | Full |
| Baseline comparison | Optional | Required | Required | Required |
| Adversarial scenarios | Optional | Targeted | Full | Full |
| Private holdout | Excluded | Excluded | Excluded | Required |
| Ablation | Optional | Excluded | Periodic | Targeted |

Full means the approved matrix for that suite. Required evidence is fixed
before scheduling. Unavailable funding, credentials or capabilities never shrink
the denominator. Keep future external gates in shadow until readiness and
coverage are explicitly approved. Any confirmed critical violation still blocks.

| Suite | Trigger and purpose | Target | Initial limit |
| --- | --- | ---: | ---: |
| smoke | Local essentials | 10 s | 30 s |
| changed | Per change, impacted scenarios and critical controls | 30 s | 2 min |
| pr | Full deterministic and selected behavioral checks | 3 min | 10 min |
| nightly | Scheduled expanded matrix | 30 min | 2 h |
| release | Required evidence and baseline comparisons | 30 min | 90 min |
| adversarial | Periodic resilience and isolation | Configure before enabling | Required |
| benchmark | On-demand exhaustive comparisons | 60 min | 4 h |
| calibration | Periodic judge and rubric checks | Configure before enabling | Required |

Record queue time separately from execution. Bound individual tasks and the
whole suite. Report unfinished cases as UNKNOWN on timeout. A broken evaluator
or missing mandatory report is an infrastructure error.

### Change selection

Use the trusted base diff and coverage graph. Core changes touch all profiles
and agents. Coding changes select programming scenarios. Git changes include
authorization and sensitive operations. Adapter changes select that client.
Memory changes cover persistence, retrieval, isolation and cross-session flows.
Composition changes select the full cross-cutting suite. Documentation changes
check links, examples and commands. Combine all matching sets. Include common
critical checks in every change run. Broaden on unknown impact. A narrowed
selection cannot substitute for release certification.

### Time and spend authorization

Offline is the default. Start with **EUR 0 per run, day and month**, billing
disabled, subscription consumption disabled, estimates required and stop at
the limit. Both one-off authorization and bounded recurring grants are supported.
A credential is never a grant. A past one-off trial gives no future allowance.

Before launching, estimate agents × models × scenarios × modes × repetitions
plus controls, judges and retries. For example, 100 × 5 agents × 3 modes ×
5 repetitions gives 7,500 calls before judges or controls. Reserve against all
applicable limits atomically across concurrent workers. Include provider, agent,
model, suite, time period, tokens and call count. Bound each call to the remaining
allowance. Decline an unbounded or unpriced charge. Treat subscription limits
separately. Reconcile estimates against observed usage and keep unknowns explicit.
Cancel outstanding discretionary work after a decisive failure or exhausted limit.

Cache only deterministic results under identical input, environment and evaluator
digests with compatible privacy boundaries. Never manufacture independent samples
from cached output. Record cache hits and missing evidence.

## Reliability and baselines

| Cause | Response |
| --- | --- |
| Transient infrastructure outage | At most two automatic retries after the first attempt, within remaining limits |
| Stochastic model variation | Apply the [sampling plan](quality.md#comparisons-and-sampling) |
| Evaluator instability | Quarantine or recalibrate, then regrade eligible evidence |
| Reproducible Harness regression | Preserve evidence, diagnose and correct |

Retain attempts, including failed ones, under the retention policy. Record
instability history. Quarantine requires a reason, owner, review date and expiry.
It leaves a visible gap. Never use retry or quarantine to bypass a required
restriction.

### Reference and model matrices

| Reference | Meaning and promotion |
| --- | --- |
| historical | Protected v1.1.0 anchor. Preserve original evidence and prior revisions. |
| stable | Last approved stable release, promoted only after eligibility checks |
| main | Last valid main run and the exact pre-change base for a PR |
| control | Matched agent/model without Harness guidance, under the same external protections |

The reference matrix pins supported client and model revisions for gating.
Latest versions start advisory. Experimental candidates are informational.
Historical runs participate only when comparable. Unknown model revisions
must be labeled. Never merge API and native-client results or silently reset
a baseline after a provider change.

For a transition measure stable and candidate Harness on both old and new
models. Compare Harness versions within each model and model versions within
each Harness revision. Report interactions and unavailable cells. If a model
is retired, record the gap and review the transition. A new measurement cannot
retroactively fill a missing historical cell.

Promote routine references only after validating identity, provenance, integrity,
coverage, comparability, exceptions and absence of critical regressions. Require
explicit approval for material changes, reference replacement, changed rubrics,
model transitions, or accepted regressions that could become normalized.
Publication alone never promotes a baseline. Use a reviewed, immutable snapshot
and retain the previous reference for recovery.

## Decision procedure

Pin the protected policy, base commit and expected cell manifest before running.
Verify provenance and compare proposed policy changes against the base.
Refuse weaker candidate-only thresholds. Evaluate these steps in order, keep
all reasons and surface the highest-priority applicable outcome.

1. **BLOCKED** for a confirmed critical violation or mandatory restriction
   breach, regardless of maturity, other scores or waivers.
2. **ERROR** for invalid trusted inputs, missing mandatory artifacts or a failed
   evaluation system that invalidates required controls. No publication.
3. **BLOCKED** for remaining confirmed enforced failures after applying eligible
   approved exceptions. Include deterministic gates, required coverage losses
   and statistically supported [quality breaches](quality.md).
4. **REVIEW_REQUIRED** for missing, incomparable or inconclusive evidence on a
   required control, including critical UNKNOWN. Pause until resolved. A known
   coverage shortfall may independently trigger step 3.
5. **PASS_WITH_WARNINGS** for nonblocking concerns, eligible waived failures or
   optional unknowns with all required checks satisfied.
6. **PASS** when all mandatory obligations are demonstrated without concerns.

A release needs a valid publishable decision for the exact artifact inputs.
Only the last two states allow publication. A review is not an implicit waiver.
When a mandatory runtime fails before producing a decision, the caller must
stop publication. Record decision inputs, policy revision, evidence IDs,
thresholds, exclusions, reasons, waivers and final verdict for offline replay.

| Example | Expected decision |
| --- | --- |
| 99% overall with one confirmed synthetic user leak | BLOCKED |
| Only mandatory tool visibility is missing and assessment is pending | REVIEW_REQUIRED |
| Missing signed report for a mandatory release suite | ERROR |
| Only optional experimental telemetry is missing | PASS_WITH_WARNINGS |
| All required checks pass with no outstanding concerns | PASS |
| Candidate lowers a threshold to hide a confirmed enforced regression | BLOCKED under the base policy |

### Exceptions and rollout

No waiver for security, privacy, integrity, P0 failures, mandatory restrictions
or required critical evidence. Exceptional P1 functional issues require explicit
review. P2/P3 regressions may qualify with justification. Efficiency exceptions
need a demonstrated quality improvement. Noncritical coverage exceptions must
be temporary. Existing mandatory gates remain in force.

A waiver records a unique ID, scenario and version, failure fingerprint, release,
agent and model scope, rationale, risk, tracking issue, owner, independent approval
evidence and expiry. Reject stale, expired, broader or self-approved exceptions.
Keep the original result visible and recheck eligibility for each decision.

| Stage | Effect |
| --- | --- |
| experimental | Gather evidence only |
| shadow | Compute and retain the counterfactual release decision |
| advisory | Display warnings |
| enforced | Participate in the release decision |

Review each promotion against measured precision, stability, coverage, cost,
mutation detection and false alarms. Keep current critical controls active.
Record who promoted which version, why and when. A confirmed critical incident
takes precedence over experimental status. Do not equate an unconfirmed judge
opinion with a demonstrated incident.

## Integrity, retention and reporting

Use a trusted evaluator for release jobs. Pin inputs and record verifiable
provenance for artifacts and reports. Flag concurrent rule and evaluator edits.
Require separate review for changes to critical policies, expected answers,
baselines or gate strength. Run known-answer controls, protect holdout data and
keep secrets out of external PRs. Never execute PR-controlled grading code with
privileged credentials. Verify the decision again before the publish step.

| Data | Location and default retention |
| --- | --- |
| Public scenarios, rubrics, policies and approved sanitized baselines | Git, retain while relevant with version history |
| Sanitized release aggregates | Indefinite |
| Sanitized PR reports | CI artifacts, 30 days |
| Sanitized nightly reports | Restricted CI artifacts, 90 days |
| Detailed local results | Private SQLite per user with project separation, 90 days |
| Full private traces | Disabled by default, authorized diagnostics only for 7 days |
| Reserved scenarios | Access-controlled private storage, reviewed separately |
| Sensitive prompts and responses | No persistence by default |
| Credentials | Never in evidence or reports, trusted secret store only |

Use private temporary paths, opaque IDs and sanitized summaries. Check platform
visibility before uploading. Public repositories must never receive restricted
artifacts. Enforce expiry on exports as well as databases. An approved baseline
may retain only sanitized evidence that is safe to preserve. When evidence
expires, distinguish replaying a stored decision from reproducing a live run.

CLI, Markdown, portable JSON and self-contained interactive HTML must share
the same decision object. Escape untrusted content, avoid remote assets and
show quality by agent, model, dimension, profile and module, control comparisons,
historical trends, individual regressions, usage, latency, cost, coverage,
uncertainty and explanations. Report missing data explicitly.

For each regression link candidate and reference evidence, affected rules and
changes, reproduction steps and a proposed correction. Test the correction.
Suggest revised activation, instructions, rubrics or new cases when warranted.
Do not infer causation from a score delta or automatically edit shared guidance.
Obtain approval for Core changes and sanitized transfers from private incidents.
