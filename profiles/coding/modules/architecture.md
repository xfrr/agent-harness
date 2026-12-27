---
version: 1
rules:
  architecture.style: { scope: engineering, strategy: override }
  architecture.organization: { scope: engineering, strategy: override }
  architecture.domain: { scope: engineering, strategy: merge }
  architecture.dependencies: { scope: engineering, strategy: merge }
  architecture.interfaces: { scope: engineering, strategy: merge }
  architecture.patterns: { scope: engineering, strategy: merge }
  architecture.communication: { scope: engineering, strategy: merge }
  architecture.persistence: { scope: engineering, strategy: merge }
  architecture.modules: { scope: engineering, strategy: merge }
  architecture.evolution: { scope: engineering, strategy: merge, activation: always }
  architecture.records: { scope: artifacts, strategy: merge, activation: on-demand, when: { tasks: [adr, architecture] } }
---
# Architecture

## architecture.style

Choose architecture to fit actual constraints. Start new systems with a modular
monolith when suitable. Use ports and adapters selectively where business
complexity warrants isolating the domain.

## architecture.organization

Group code by domain or feature. Adapt each module's internal structure to its
needs. Use vertical slices for independently evolving use cases.

## architecture.domain

Use consistent domain language and identify boundaries even in small projects.
Apply tactical domain-driven design patterns when business complexity warrants them.

## architecture.dependencies

Keep dependencies directional and acyclic. Isolate business logic from frameworks
and infrastructure where useful. Allow direct dependencies in simple components.

## architecture.interfaces

Consider interfaces for multiple implementations, module contracts, external
systems or meaningful test isolation. Introduce one only when the boundary or
substitution benefit justifies the extra code.

## architecture.patterns

Use idiomatic features first. Justify complex patterns against concrete problems.

## architecture.communication

Start with direct synchronous calls. Consider events for decoupling, deferred
work or independent scaling. Consider CQRS when reads and writes have materially
different requirements.

## architecture.persistence

Share models in simple CRUD applications when practical. Separate domain and
persistence models when storage concerns distort the domain. Keep infrastructure
details local to the components that need them.

## architecture.modules

Keep modules cohesive and loosely coupled. Give each ownership of its business
rules and a narrow public API. Hide implementation details and avoid generic
utility folders without a clear responsibility.

## architecture.evolution

Respect existing architecture. Plan the transition before mixing styles and get
approval for major changes.

## architecture.records

Reserve concise Markdown ADRs for consequential, long-lived or costly-to-reverse
decisions. Follow existing conventions or number records sequentially in docs/adr/.
Include status, context, decision, alternatives, reasons for rejecting them and
consequences. Preserve superseded records and link to their replacements.
