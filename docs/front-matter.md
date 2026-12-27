# Instruction metadata v1

Use this format for the Markdown instruction sources declared in the manifest.
Documentation, runtime task messages, memory records and generated outputs are
outside this schema. The manifest and the metadata have independent versions.

```markdown
---
version: 1
rules:
  reply.language: { scope: conversation, strategy: override }
  reply.summary: { scope: conversation, strategy: merge }
---
# Communication

## reply.language

Respond in the language of the request.

## reply.summary

Mention material verification gaps.
```

## Required fields

| Field | Type | Meaning |
| --- | --- | --- |
| version | Integer | Exactly 1 |
| rules | Nonempty mapping | Each key is a stable rule ID |
| rules.&lt;id&gt;.scope | String | An eligible scope from harness.yaml or global for Core policies |
| rules.&lt;id&gt;.strategy | String | override, merge or restrict |

Use UTF-8, LF or CRLF and exact delimiter lines. Follow the closing delimiter with
one H1 title. Each ID must match `^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$` and have
exactly one nonempty H2 section with the same ID. Every line starting with
`## ` opens a rule, even inside code examples. Use H3 for internal headings.
Do not place instructions before the first rule. Unknown fields, duplicate keys,
aliases and unmatched sections are invalid. Rule order carries no priority.

## Optional fields

Each rule accepts `activation` and, for conditional or on-demand rules, `when`.
Use `when.technologies` for [detected ecosystems](detection.md).
See [activation semantics](activation.md) for valid combinations. A restriction
may omit activation or explicitly use `always`.

## Resolution contract

Use the same ID across layers for the same decision and target. Use distinct IDs
for different targets. Changes of scope or strategy for a reused ID are invalid.
A selected layer can define an ID once. Profiles are mutually exclusive.
The source determines layer, priority and visibility. A file cannot assign them.

- `override` selects the highest eligible definition of the ID.
- `merge` keeps compatible contributions and their origins. Flag incompatible
  requirements for review under the [composition rules](composition.md).
- `restrict` adds a limit. No layer can remove an applicable restriction.
  Core policies require global scope, restrict and the reserved policy. prefix.

The validator checks structure and cross-layer consistency. It cannot infer
whether two differently named rules mean the same thing, verify natural language
compatibility or enforce permissions. The manifest is trusted configuration.
Use `npm run validate` for shared files and the example project. Use
`npm run validate -- --private` locally to include available private preferences.
Never publish private validation output.
