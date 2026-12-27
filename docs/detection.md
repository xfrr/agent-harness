# Local technology detection

From the checkout run the CLI directly. Replace the sample paths with the
consumer root and its project-relative subdirectory.

```sh
./cli/harness.mjs detect
./cli/harness.mjs detect --project /path/to/repo --json
./cli/harness.mjs detect --project /path/to/repo --scope apps/web
./cli/harness.mjs compose --project /path/to/repo --auto --intent review
./cli/harness.mjs explain dependencies.go --project /path/to/repo --scope services/api
./cli/harness.mjs conflicts --project /path/to/repo --auto
```

Detection scans marker names locally. It does not open marker files, run project
commands or contact the network. The composer still reads the harness sources and
consumer configuration to evaluate rules. The explicit profile wins over the
consumer profile. Detection defaults to coding if neither is set.

## Markers

| Technology ID | Evidence |
| --- | --- |
| go | go.mod, go.work |
| node | package.json (JavaScript package ecosystem) |
| typescript | tsconfig.json, tsconfig.*.json |
| python | pyproject.toml, requirements.txt, setup.py |
| rust | Cargo.toml |
| jvm | pom.xml, build.gradle, build.gradle.kts |
| docker | Dockerfile, Dockerfile.* |
| docker-compose | compose.yaml, compose.yml, docker-compose.yaml, docker-compose.yml |
| terraform | *.tf |

Markers are case-sensitive hints. For example, package.json alone cannot establish
the runtime or language used by every package. The report lists each marker path
and the number of active rules per module. JSON includes technologies, evidence,
projects grouped by marker directory, profile, modules with active rule IDs and
structural conflict IDs. Zero matches is valid. Exit 1 indicates conflicts and
exit 2 indicates invalid input or a scan error.

## Monorepos

By default the union of technologies across the entire tree informs activation.
Each directory containing a marker is a group, without parsing workspace membership.
For example, services/api/go.mod activates Go for the whole tree and for
`--scope services/api`. With `--scope apps/web` neither that sibling nor root
markers contribute. Root .harness configuration and rules still apply. The selected
directory must exist. Unreadable directories fail the scan.

The scanner skips symlinks, hidden directories, node_modules, vendor, dist, build,
coverage, target, out, venv, __pycache__, site-packages and bower_components.
It does not interpret .gitignore. Visible examples and fixtures may count.
Review returned paths before sharing reports.

## Connecting evidence to rules

In a profile manifest or rule definition, a conditional gate can use exactly one
of when.files and when.technologies. This example belongs in a rule header.

```yaml
example.frontend:
  scope: engineering
  strategy: merge
  activation: conditional
  when:
    technologies: [node, typescript]
```

Any listed technology suffices. Existing file gates receive recognized marker
basenames and valid project-relative labels. A marker under a directory containing
spaces still contributes its basename and technology. The current coding profile
uses go.mod or go.work for Go. Other technologies are available to custom rules.

Session selectors stay separate from [progressive sync](native-loading.md), which detects shared project markers independently. Compose, explain and conflicts accept --auto with
explicit file and intent labels. Explicit file labels supplement file matching
without inventing detected technologies. Detect itself accepts an intent but
rejects synthetic files, task documents and private preferences. Full composition
and native synchronization retain their previous defaults. No task is inferred.
