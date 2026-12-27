# Evaluation frameworks reviewed for phase 15

Research snapshot for [Evals 1.0.0](v1/README.md), 2026-12-27. This is a review of
first-party documentation and source repositories. No framework was installed,
timed or given access to a model, private dataset or client account. License labels
refer to the linked project, with exceptions noted. Recheck the exact revision,
transitive dependencies, dataset terms and redistribution rights before adoption.

## Selection criteria

Can the tool exercise an agent, preserve evidence and express our checks? Can it
run locally with external access denied? How much provider coupling, runtime
maintenance, data exposure and integration work would it add? What would a
failed dependency do to existing CI? The cost assessments below are engineering
estimates for this Node.js project. Local execution alone says nothing about
where an external model, judge, telemetry client or trace exporter sends data.

| Candidate and primary evidence | Useful capability | Local operation, coupling and maintenance | Decision and privacy boundary |
| --- | --- | --- | --- |
| [Promptfoo, MIT](https://github.com/promptfoo/promptfoo) | Declarative [assertions](https://www.promptfoo.dev/docs/configuration/expected-outputs/), [repeats and filters](https://www.promptfoo.dev/docs/usage/command-line/) and [executable providers](https://www.promptfoo.dev/docs/providers/custom-script/) | Low to medium integration cost. Node CLI fits the existing toolchain. Provider choice determines network needs. Standard output alone loses structured tool events. | First candidate for exchanging single-turn cases and deterministic scores. Only use allowlisted wrappers and sanitized inputs. Never infer a missing trace from stdout. |
| [Inspect AI, MIT](https://github.com/UKGovernmentBEIS/inspect_ai) | [Tasks, solvers and scorers](https://inspect.aisi.org.uk/), [sandboxed tools](https://inspect.aisi.org.uk/sandboxing.html) and [evaluation logs](https://inspect.aisi.org.uk/eval-logs.html) | Medium to high. Local Python worker, model integration and sandbox management. Flexible across providers. Logs may contain full transcripts. | Candidate for controlled multi-turn experiments. Import selected event summaries through a process boundary. Keep raw logs private. |
| [Harbor, Apache-2.0](https://github.com/harbor-framework/harbor) | [Agent trials, task verifiers and sandbox integrations](https://docs.harborframework.com/) suit repository tasks. | Medium to high. Local Docker or a separate environment provider and agent setup. Model access depends on the agent. | First candidate for isolated functional trials. Separate verifier from agent, keep expected outputs outside writable fixtures and disable cloud execution by default. |
| [DeepEval, Apache-2.0](https://github.com/confident-ai/deepeval) | [Tool correctness](https://deepeval.com/docs/metrics-tool-correctness) and [G-Eval](https://deepeval.com/docs/metrics-llm-evals) | Medium. Python metrics can consume captured cases. Semantic scoring adds model dependency, calibration and possible data transfer. | Candidate for a second opinion on redacted observations. Require versioned rubrics and human agreement before use in gates. |
| [Google ADK Python, Apache-2.0](https://github.com/google/adk-python) | [Tool trajectories and multi-turn criteria](https://google.github.io/adk-docs/evaluate/criteria/) | Medium to high. Python and ADK event conventions. Mapping external CLI evidence and provisioning judges adds work. | Reference for ordered and alternative tool paths. Avoid requiring ADK instrumentation in five native clients. |
| [OpenAI Evals registry](https://github.com/openai/evals) | Public examples, templates and reusable benchmark definitions. [MIT with dataset exceptions](https://github.com/openai/evals/blob/main/LICENSE.md). | Medium. Python runner, separate dataset distribution and provider-specific setup. Downloaded data needs independent review. | Use as design precedent. Do not copy datasets automatically. The repository and hosted product have distinct lifecycles. |
| [Langfuse](https://github.com/langfuse/langfuse) | Trace collection, evaluation and self-hosted analysis. [MIT outside specified enterprise and third-party components](https://github.com/langfuse/langfuse/blob/main/LICENSE). | High for local-first CI. Adds a service, identity management, retention and telemetry transport even when self-hosted. | Defer shared dashboards. Consider sanitized aggregate export only if team collaboration justifies running a service. |

## Provider-specific paths

- [OpenAI's migration guide](https://platform.openai.com/docs/guides/evals) directs
  users of the retired hosted Evals API and dashboard to Promptfoo. Avoid a new
  dependency on those hosted endpoints.
- [Google Cloud evaluation](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/evaluation-overview)
  offers static and adaptive rubrics. Freeze criteria across a matched comparison.
- [Amazon Bedrock evaluation](https://docs.aws.amazon.com/bedrock/latest/userguide/evaluation.html)
  supports programmatic jobs and human review. Managed jobs need a separate
  data handling and spending decision.
- [Claude evaluation guidance](https://docs.anthropic.com/en/docs/test-and-evaluate/eval-tool)
  describes code and model grading against measurable criteria. Reuse that
  distinction without requiring a provider console.

Treat hosted results as a separate measurement channel. Agent wrappers, model
endpoints and judges can change independently. None of these sources establishes
that a particular desktop client used a skill or honored a restriction.

## Integration experiments and rejection criteria

Run only after the relevant contracts and isolation levels exist. Pin versions,
record licenses and setup steps, use synthetic fixtures, disable exports, check
attempted egress and measure cold install size, wall time and operator effort.
No candidate is approved as a dependency by this review.

1. Round-trip a passing, failing and unknown case through Promptfoo. Compare
   IDs, repetitions, evidence and null values against the native result. Reject
   lossy conversions for gating. A lossy viewer may remain informational.
2. Run the same two-turn scope change with an Inspect worker and a reference
   adapter. Verify event order, revocation, redaction and cleanup after timeout.
3. Run a small repository repair with Harbor. Require an independent verifier,
   no host mounts or real credentials, reproducible reset and bounded resources.
4. Only if semantic coverage is still missing, compare a DeepEval metric to the
   human calibration set. Require the [judge thresholds](v1/quality.md#judge-calibration).
5. Prefer the least costly passing option. Record measured trade-offs in a new
   ADR before adding a mandatory runtime. If candidates fail, retain native
   deterministic checks and report unavailable capabilities explicitly.

See [ADR 0002](../adr/0002-evaluation-boundaries.md) for the architecture decision.
