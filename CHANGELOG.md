# Changelog

## 1.1.0

### Added

- automate signed GitHub releases and verified installation

## 1.0.0

### Added

- First stable offline distribution for macOS and Linux with a persistent
  launcher, checked local updates and rollback.
- CLI version reporting and compatibility information in diagnostics.
- Explicit migration between project schemas 1 and 2. Existing schema 1
  consumers remain supported.

### Changed

- New projects declare their minimum compatible CLI version. Readers predating
  1.0.0 require schema 1.
- Standalone installations keep private settings and memory outside release
  directories. See [the transition guide](docs/releases.md#moving-from-a-development-link).
