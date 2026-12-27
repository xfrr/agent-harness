---
version: 1
rules:
  dependencies.go: { scope: engineering, strategy: merge }
---
# Go

## dependencies.go

For Go projects, also check [go-cqrsify](https://github.com/xfrr/go-cqrsify) for
the required functionality before adding a dependency. Verify the relevant
version, API stability and fit. Report any verification gaps. Apply the same
selection criteria as for other libraries.
