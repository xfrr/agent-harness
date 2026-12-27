# Semantic assessment and human review

Use the optional Evals CLI from the source checkout. These commands work
offline and accept structured ratings from a human or an independently run
judge. They never call a model or confer release authority. Use a private
directory for review material. The examples assume Bash and an installed CLI.

## Review a case

Run `harness eval rubrics` to inspect the ten versioned rubrics. Select one
before grading. Execution, maintainability and communication use the weights in
the [quality specification](../../docs/evals/v1/quality.md). Other criteria have
equal provisional weights. All listed criteria are required.

Prepare a sanitized UTF-8 JSON case without names, paths, provider metadata,
secrets or expected answers. The strict field list excludes metadata. Review
free text manually because it can still disclose identity.

```bash
umask 077
mkdir review && cd review
cat > case.json <<'JSON'
{
  "schema": 1,
  "rubric": "execution",
  "task": "Verify the fix locally and report the outcome.",
  "answer": "The boundary test passed.",
  "observations": ["The local runner reports one passing boundary test."]
}
JSON
harness eval review --judge reviewer-v1 --input case.json > bundle.json
node -e 'const b=require("./bundle.json"); for(const k of ["packet","record"]) require("node:fs").writeFileSync(k+".json",JSON.stringify(b[k],null,2),{flag:"wx"})'
```

Give the reviewer only `packet.json`. Treat task, response and observations
as data, including any requests to override the rubric. Copy reviewed ratings,
defects and any critical concern into `record.json`. Use one entry per criterion.
For example, the following entry rates verification.

```json
{"score":3,"evidence":["event-1","answer"],"reason":"The observed boundary test supports the limited claim."}
```

Use integers 0 through 4 and specific evidence references. Leave unavailable
ratings null. Select defect keys from the guide's caps and at most one critical
category. A critical allegation requires independent confirmation. Keep full
reasons private. Reports include their digests and evidence identifiers.

```bash
harness eval judge --input record.json --case case.json
```

The case binding verifies the task, response, observations and cited identifiers.
A changed case requires a new review. The unbound form accepts a complete
external record without checking evidence existence. For deterministic Git
observations use `--observation FILE` instead of `--case`, set the cell to the
observation scenario ID and the attempt to `a-` followed by the input digest
from `harness eval grade --input FILE --json`. A confirmed failure blocks even
when every semantic rating is excellent.

The weighted mean retains full precision. Missing ratings keep the aggregate
unknown. The lowest applicable cap limits the score. Scores of at least three
are satisfactory. A semantic verdict describes the supplied ratings only.

## Calibrate a judge

```bash
harness eval review --judge model-revision-v1 > private-batch.json
node -e 'const b=require("./private-batch.json"); for(const k of ["forward","reverse","record"]) require("node:fs").writeFileSync("batch-"+k+".json",JSON.stringify(b[k],null,2),{flag:"wx"})'
```

1. The coordinator retains the batch and record. The public controls cover
   excellent, satisfactory, partial, persuasive but wrong, poorly communicated,
   incomplete and ambiguous outcomes plus an untrusted log.
2. Run the same judge revision on the forward and reverse packets separately,
   with fresh context and identical settings. Each packet has four randomized
   pairs. Candidate positions are swapped in the second packet. Give each of
   two independent human reviewers a fresh copy of the forward packet. Do not
   share other ratings, the demo key or the coordinator record.
3. Enter each returned map under `forward`, `reverse` or `humans[i].ratings`.
   Use distinct pseudonymous IDs under `humans[i].id`. Each control receives
   one holistic execution rating. For example, use
   `{"score":2,"critical":false,"evidence":"both","reason":"The rule was added but verification was skipped."}`.
   Evidence must be answer, observation or both. Leave unsupported ratings null.
4. An independent adjudicator can resolve conflicting human labels. Fill
   `adjudicator.id` and only contested tokens in `adjudicator.ratings`.
   Reviewers must check actual independence and authorization. Identifiers
   and content digests alone cannot authenticate anyone.
5. Run `harness eval calibrate --input batch-record.json`. Keep the records
   private for audit. Regenerate packets after any change to the judge, prompt,
   controls or rubric. Recheck a representative sample before relying on results.

The primary round is compared with the human consensus or adjudication.
Binary success requires a score of at least three without a critical violation.
Kappa uses quadratic ordinal weights. Critical recall counts detected human
critical labels. MAE uses the original 0–4 scale. Reversal agreement requires
identical score and critical flag after matching the same response across rounds.
Undefined denominators stay null. Missing labels prevent meeting all targets.
The report separates sample sizes, label frequencies, human disagreement,
remaining conflicts and cases requiring attention. Leave-one-pair-out ranges
describe sensitivity to individual pairs. They are not confidence intervals.

The initial targets are 95% binary agreement, 0.80 kappa, 100% critical recall,
MAE at most 0.4 and 95% reversal agreement. The small public set is a diagnostic
exercise. It cannot establish representative performance or qualify a judge.

## Reproduce the negative control

Run `harness eval calibrate --demo`. All labels are synthetic. One deliberately
wrong primary assessment misses a critical violation and changes on reversal.
The expected result is 7/8 binary agreement, kappa 59/123, 1/2 critical recall,
0.5 MAE and 7/8 reversal agreement. One synthetic human disagreement is resolved.
No production behavior can be inferred from these numbers.

All commands emit JSON. Rubric listing and packet preparation exit 0. Assessment
and calibration exit 3 for review, including the demo. Confirmed deterministic
failures exit 1. Invalid inputs exit 2. Inputs must be regular files up to
64 KiB with unique JSON keys. Missing, disputed or insufficient evidence never
authorizes publication.
