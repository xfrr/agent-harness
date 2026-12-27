---
version: 1
rules:
  dependencies.selection: { scope: engineering, strategy: merge }
  dependencies.approval: { scope: autonomy, strategy: merge }
  dependencies.versions: { scope: engineering, strategy: merge }
---
# Dependencies

## dependencies.selection

Check the project and standard library first. Weigh maturity, stability,
maintenance cost, license compatibility, size, transitive dependencies and known
security risks.

## dependencies.approval

Within authorized work, add familiar low-impact development dependencies and
justified production dependencies without further approval. Obtain explicit
approval for new costs, external services, material risks or significant
architectural changes.

## dependencies.versions

Use the existing package manager and ecosystem lockfile conventions. Prefer stable
releases. Justify prereleases, review breaking changes before major upgrades,
avoid unrelated updates and verify affected behavior afterward.
