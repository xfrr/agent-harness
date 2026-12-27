---
version: 1
rules:
  docs.purpose: { scope: artifacts, strategy: merge }
  docs.readme: { scope: artifacts, strategy: merge, activation: on-demand, when: { tasks: [readme, docs] } }
  docs.organization: { scope: artifacts, strategy: merge }
  docs.api: { scope: artifacts, strategy: merge }
  docs.examples: { scope: artifacts, strategy: merge }
  docs.changelog: { scope: artifacts, strategy: merge, activation: on-demand, when: { tasks: [changelog, release, docs] } }
  docs.versioning: { scope: artifacts, strategy: restrict }
  docs.updates: { scope: artifacts, strategy: merge, activation: always }
  docs.maintenance: { scope: artifacts, strategy: merge }
  docs.agentfiles: { scope: artifacts, strategy: restrict }
---
# Documentation

## docs.purpose

Treat documentation as part of the product. Explain decisions, constraints and
business concepts concisely. Avoid restating obvious code.

## docs.readme

Keep the README a concise entry point. Cover purpose, prerequisites, setup,
configuration, quick start, examples, development, tests, execution, architecture,
limitations, licensing and contributions as applicable. Link to detailed guides.

## docs.organization

Follow existing conventions. Default to Markdown in docs/ for general guides and
colocate module-specific guidance where useful. Use Mermaid for helpful diagrams.
Avoid empty or unnecessary documentation structures.

## docs.api

Use idiomatic API documentation tools. Explain public behavior, relevant inputs,
results, errors, side effects and constraints. Add clarifying examples and
maintain existing OpenAPI specifications. Avoid repeating signatures.

## docs.examples

Keep examples focused, reproducible and safe with fictional data. Verify them when
feasible and favor runnable examples integrated into tests where supported.

## docs.changelog

Follow existing release notes conventions. Use Keep a Changelog when introducing a
needed changelog. Record consumer-facing changes, highlighting incompatibilities,
deprecations and migrations. Omit trivial internal changes.

## docs.versioning

Respect project versioning and favor Semantic Versioning when appropriate.
Classify major, minor or patch impact where applicable, accounting for 0.x
maturity. Document breaking changes and migrations. Obtain authorization before
changing versions.

## docs.updates

Update affected documentation in the same task as changes to public behavior,
significant features, setup, configuration, contracts, APIs or architectural
decisions. Correct inaccuracies within scope.

## docs.maintenance

Check links and consistency with code. Keep one authoritative source. Propose
retiring obsolete documents. Automate generation when beneficial and authorized.

## docs.agentfiles

Keep temporary plans, progress notes and session context out of the repository
unless explicitly requested. Generate agent-specific files from shared sources.
Exclude private information and personal conversation references from shared
documents.
