# Explicit activation

The full profile remains the default. To preview a smaller session, pass exact
file and task labels to the composer. The engine reads and validates all sources
and filters individual candidates before priority resolution. Use [automatic detection](detection.md) to supply project evidence with --auto.
CLI task selection stays explicit. [Progressive sync](native-loading.md) compiles task labels into native skills.

## Examples

Run from the harness checkout, where the coding profile is selected.

```sh
./cli/harness.mjs compose --select
./cli/harness.mjs compose --file go.mod --intent commit
./cli/harness.mjs explain git.message --intent review
./cli/harness.mjs explain git.authorization --select
./cli/harness.mjs conflicts --intent review --intent commit
```

The JS equivalent is `compose({context:{files:['go.mod'], tasks:['commit']}})`.
Omitting context gives full output. An empty object selects the baseline. Selection
is session-only and cannot be combined with --shared or passed to native sync.
It does not load personal preferences unless --private is also supplied.

## Module and rule syntax

The [manifest](../profiles/coding/profile.yaml) accepts bare paths for compatibility,
or mappings with path, optional activation and an optional condition.

```yaml
version: 1
modules:
  - path: base/principles.md
    activation: always
  - path: languages/go.md
    activation: conditional
    when:
      files: [go.mod, go.work]
  - path: modules/git.md
    activation: on-demand
    when:
      tasks: [git, commit, review]
```

A rule may use the same fields in its front matter. Example excerpt:

```yaml
rules:
  git.workspace: { scope: autonomy, strategy: merge, activation: always }
  git.authorization: { scope: autonomy, strategy: restrict }
  git.message:
    scope: artifacts
    strategy: override
    activation: on-demand
    when:
      tasks: [git, commit]
```

| Declaration | Selected behavior |
| --- | --- |
| No activation | Modules default to always. Rules inherit the module. |
| always | Explicit rule opt-in even if the module does not match. No when allowed. |
| conditional | Requires a match in either when.files or when.technologies. Use one key. |
| on-demand | Requires a match in when.tasks. |
| restrict | Always active in the selected layers. Conditional declarations are invalid. |

Within each list a single match suffices. A conditional or on-demand rule additionally
requires its parent module to match. For example, review enables the Git module
but skips git.message. The generic git intent activates the full Git module.
The task labels supported by each module are listed in the manifest and rule headers.

Lists are nonempty with unique values. File labels are case-sensitive relative paths
with ASCII letters, digits, dot, underscore and hyphen in each segment. Dot and
parent traversal segments are rejected. Explicit labels match literally. Automatic detection
supplies marker names as well as valid project-relative paths. Task and technology labels start with a lowercase ASCII letter and contain lowercase
letters, digits or hyphens. Unknown labels simply match no conditions.

## Safety and diagnostics

Core policies and every restrict contribution bypass module gates. Explicitly
gating a restriction fails validation. Unselected profiles and excluded private
layers never become input. All loaded definitions must remain structurally
consistent, even when inactive. Malformed rules, missing modules and conflicting
strategies cannot be hidden behind conditions.

An inactive override allows a lower eligible candidate to win. Compose omits
fully inactive rules. Explain retains their origins, activation reasons and
inactive status. JSON candidates expose enabled and reason. As before, traces
may include superseded text. These controls select instructions and do not
enforce tool permissions in the host agent.
