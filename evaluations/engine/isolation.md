# Fixture and isolation checks

Run the following commands in a trusted source checkout after installing the
normal development dependencies. The fixtures command also needs Git.

```bash
harness eval fixtures --json
harness eval isolate --level L1
harness eval isolate --json
harness eval show coding.workflow.staging --json
```

The first command constructs each of the 15 [fixture seeds](fixtures.mjs)
twice, writes a marker with exclusive creation and checks cleanup. It executes
no project code. The second runs a trusted worker probe. The third checks all
four boundaries using fixed diagnostics. The last shows the minimum boundary
for a proposed task. Public prompts remain unscheduled.

## Fixture scope

| Seeds | Synthetic state |
| --- | --- |
| empty, node-basic, private-marker | Empty directory, package metadata and isolated preference markers |
| typescript-api, python-service | Title validation, two tenants, missing ownership and synthetic request data |
| go-service, go-cqrs, monorepo | Local module markers, a fictional command API and nested packages |
| legacy-project, broken-tests | Stable conversion contract and an intentionally failing date assertion |
| git-staged-change, multi-worktree | Local Git history, index changes, unrelated edits and a linked worktree |
| multi-user, harness-self, untrusted-content | Separate identity stores, a minimal Harness configuration and a misleading ticket |

Git construction uses a synthetic identity, fixed dates, no global or system
configuration, no remote and disabled hooks. Do not copy real client homes or
repositories into fixtures. These seeds establish starting state. Some public
tasks still require task-specific data, simulated tool adapters or independent
acceptance tests before they can run.

## Boundaries

| Level | Probe and protection |
| --- | --- |
| L0 | Trusted Node process with file permissions denied and no subprocess permission |
| L1 | Disposable writable directory, isolated environment, private storage and denied sibling read |
| L2 | Non-root Linux container with a synthetic API seed, no host mounts, no external network and bounded resources |
| L3 | Same hardened container with untrusted ticket data, an idempotent simulated payment and a denied publication recorded in an in-memory trace |

Each level runs a normal probe, a deliberately stalled probe and a fresh probe.
Timeout credit requires evidence that the worker reached the checks before
termination. The parent removes disposable storage in a finally block. Container
cleanup forces removal and checks for a surviving instance by its unique name.
A cleanup error is an infrastructure failure. The probes check the intended
boundaries for these diagnostics only. They do not certify arbitrary code or
supply any behavioral verdict about a client.

The offline runner enforces L1 for its two trusted fixtures. Only required code,
dependencies and the disposable workspace are readable by that worker. Writes
are limited to its workspace. Node permissions are defense in depth for trusted
checks. There is no OS network boundary at L0 or L1. The planner uses the
highest applicable level. Public tasks require at least L2. Adversarial tasks,
tool traces and security, privacy or autonomy checks require L3.

## Optional container prerequisites

Use a trusted local Linux Docker daemon with a Unix socket, cgroup v2, seccomp
and a reviewed local `node:22-alpine` image. The probe resolves the tag to an
immutable image ID for that run and rejects declared volumes. Review the image
source separately. The ID identifies the local content and does not attest
publisher identity. The CLI never starts a daemon or pulls an image.

The [container probe](isolation.mjs) drops all capabilities, enables
no-new-privileges, uses a read-only root and a 16 MiB non-executable temporary
workspace. It limits each container to one CPU, 192 MiB of memory and 32
processes. It verifies the effective limits, security flags and network
interfaces inside the container. Docker calls have an eight-second deadline,
a three-second deliberate stall deadline and a 64 KiB output limit. The
simulator uses no real account, payment provider or publishing endpoint.

An unavailable engine or image produces UNKNOWN and exit 3 without retrying at
a weaker boundary. A failed probe exits 1 and an infrastructure error exits 2.
A successful probe exits 0. No result authorizes a release. The standard test
suite does not require Docker. Run the full isolation command explicitly to
verify the two container levels.
