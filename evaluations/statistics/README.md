# Paired comparisons and model transitions

Phase 23 adds a fixed, offline analysis of two snapshots. No client, model,
network or baseline promotion is invoked. Use the source checkout with
dependencies installed. The statistical thresholds remain provisional.

## Compare two revisions

Run the first two commands in each checkout. Use separate filenames for the
two snapshots. For revisions predating the snapshot command, run the suite in
the original checkout and convert its saved output with the current evaluator.
Supply the actual tested Git revision. The CLI records that assertion without
authenticating it. Only use reviewed runs from clean checkouts.

```bash
harness eval run --suite p0 --json > run.json
harness eval snapshot --input run.json --revision "$(git rev-parse HEAD)" > candidate.json
harness eval compare --baseline base.json --input candidate.json --reference main
harness eval compare --baseline base.json --input candidate.json --reference main --json
```

The converter rebuilds the complete unfiltered suite plan and checks its
digest, attempts, assertion identities, scores and totals. Unknown observations
stay null. It maps binary passes to 4 and failures to 0. Each assertion is
matched separately and the composition engine remains a separate group.
Offline results evaluate instruction delivery only. The optional Git revision,
package version and rule source digest form the offline revision ID.

Use stable for the approved release, main for the reviewed pre-change base,
historical for the protected v1.1.0 anchor and control for a matched
without-harness experiment. The last two require the exact baseline version
labels `v1.1.0` and `without-harness`. A historical snapshot requires actual
comparable evidence. The CLI never creates missing measurements, selects a
new reference on a model change or grants publication rights.

## Import stochastic measurements

The following example describes one side of a version comparison. Prepare
a second document with the other Harness version and its observed scores.
Use sanitized IDs and immutable revisions. Snapshot and run files must be
regular UTF-8 JSON files with unique keys, at most 4 MiB. A snapshot supports
100 cohorts and 10,000 rows. Individual grader observations retain their
64 KiB limit.

```json
{
  "schema": 1,
  "version": "harness-a",
  "suite": "suite-1",
  "grader": "judge-1",
  "rubric": "execution-1",
  "cohorts": [{
    "series": "primary",
    "agent": "codex",
    "channel": "native",
    "client": "client-1",
    "profile": "coding",
    "mode": "hybrid",
    "runtime": "linux-1",
    "config": "settings-1",
    "cache": "cold",
    "dimension": "execution",
    "kind": "stochastic",
    "model": "model-r1",
    "nextModel": "model-r2",
    "samples": [
      {"scenario":"titles-v1","fixture":"fixture-v1","language":"en","seed":1,"score":3,"next":4},
      {"scenario":"titles-v1","fixture":"fixture-v1","language":"en","seed":2,"score":4,"next":null}
    ]
  }]
}
```

Predeclare the suite, family, scenario revisions, sample size and repetition
seeds before collecting data. Use one fixed analysis, fresh sessions and
alternating run order. Record unobserved planned samples explicitly as null.
A row omitted on both sides cannot be inferred. Give related repetitions the
same scenario ID. Pin the runtime, settings, cache and client. Use separate
series for additional model cohorts. Set model to null if the resolved revision
is unknown. Set nextModel and every next value to null outside transitions.

Use final capped scores on the 0–4 scale, with 3 as the satisfaction threshold.
Keep critical dimensions separate and supply confirmed failures only. A
suspected breach awaits independent confirmation and remains unknown. Match
the same suite, rubric, grader, cohort, scenario, fixture, language and seed.
The comparator never pools agents or channels. Duplicate matches are errors.
Missing or incompatible cells remain visible under excluded. The sample ID
is the canonical digest of the scenario, fixture, language and seed tuple.

## Read the results

- The primary effect is the baseline satisfactory rate minus the candidate
  rate in percentage points. A positive value means deterioration. Score
  differences use candidate minus baseline. Each scenario contributes one
  mean across its matched observations. Lost and gained counts are raw pairs.
- Score intervals use 2,000 reproducible paired percentile bootstrap draws of
  whole scenario clusters. The report includes the seed. Fewer than two
  independent clusters give no score interval. A constant observed score
  change can have a zero-width bootstrap interval.
- Rate gates use a conservative inversion of the bounded-variable inequality
  in [Hoeffding's Theorem 1](https://doi.org/10.1080/01621459.1963.10500830).
  The loss interval combines bounds on both paired discordance rates with
  half the error budget each. This retains uncertainty on small unanimous
  samples. Both intervals have 95% marginal coverage under independent clusters.
- The absolute minimum and maximum loss are tested separately against the
  fixed v1 policy. The p-values invert the two-sided bounds. Apply
  [Holm adjustment](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/p.adjust.html)
  across both tests for every planned stochastic Harness contrast per agent.
  Missing tests retain their slots. A decision needs an interval strictly
  on one side of its threshold and an adjusted p-value at most 0.05.
  Incomplete contrasts remain unknown. For independent binary pairs,
  [exact McNemar](https://www.statsmodels.org/stable/generated/statsmodels.stats.contingency_tables.mcnemar.html)
  provides a separate descriptive equal-rate test. It does not test the
  allowed loss margin. Repeated scenarios suppress this diagnostic.
- Confirmed critical and deterministic failures block immediately. Deterministic
  results do not use statistical inference. One agent's failure remains visible
  even if other agents improve. No weighted global score can offset a failure.

## Model transitions

Pin both model revisions in both snapshots. The four contrasts measure
Harness changes on each model and model changes on each Harness version.
The score interaction is the Harness improvement on the new model minus
the Harness improvement on the old model. Only complete four-way matches
contribute. The models array lists baseline current, candidate current,
baseline next and candidate next. Each contrast names its endpoints.
A retired model leaves a gap. All transitions require review even when
both Harness comparisons pass. Model-only contrasts are descriptive.

Run `harness eval compare --demo` for five synthetic controls. The deliberately
seeded regression returns 1. The command also demonstrates a passing cohort,
a small sample, an unknown revision and a model transition. No demonstration
value measures a real client's performance.

Exit 0 means the supplied comparison passed, 1 indicates a detected failure,
2 indicates invalid input and 3 requires review. Every report has
`releaseEligible: false`. Inputs are caller-supplied evidence. Digests support
replay and cannot authenticate the origin, approvals or completeness of a run.
