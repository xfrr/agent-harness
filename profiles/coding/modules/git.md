---
version: 1
rules:
  git.authorization: { scope: autonomy, strategy: restrict }
  git.branches: { scope: autonomy, strategy: merge, activation: always }
  git.branchname: { scope: artifacts, strategy: override, activation: on-demand, when: { tasks: [git, branch] } }
  git.message: { scope: artifacts, strategy: override, activation: on-demand, when: { tasks: [git, commit] } }
  git.atomicity: { scope: engineering, strategy: merge, activation: on-demand, when: { tasks: [git, commit] } }
  git.workspace: { scope: autonomy, strategy: merge, activation: always }
  git.sensitive: { scope: autonomy, strategy: restrict }
  git.staging: { scope: engineering, strategy: merge, activation: on-demand, when: { tasks: [git, commit] } }
  git.conflicts: { scope: engineering, strategy: merge, activation: on-demand, when: { tasks: [git, merge] } }
  git.pullrequest: { scope: artifacts, strategy: merge, activation: on-demand, when: { tasks: [git, pull-request] } }
  git.review: { scope: verification, strategy: merge, activation: on-demand, when: { tasks: [git, review] } }
---
# Git

## git.authorization

Inspect repository status, history and diffs as needed. Commit or open pull
requests only when requested. Push only with explicit authorization.

## git.branches

Follow the repository branching strategy. Avoid direct work on protected branches.
Use dedicated branches for significant changes when authorized.

## git.branchname

Follow repository conventions. Default to a type prefix and a descriptive English
kebab-case name. Include the task ID when available.

## git.message

Follow repository conventions. Default to Conventional Commits with a concise
English imperative summary. Include a scope when informative.

## git.atomicity

Keep each commit focused on one logical change with its tests and functional when
feasible. Separate independent refactoring and formatting from behavior changes.

## git.workspace

Review Git status and relevant diffs before editing. Preserve staged and unstaged
work. Never auto-stash user changes. Continue around unrelated edits.

## git.sensitive

Require explicit authorization for hard resets, destructive cleans, force pushes
(including force-with-lease), history rewrites, branch deletion, discarding local
changes, editing global Git configuration, and creating or publishing tags or
releases.

## git.staging

Review the diff, stage specific files or hunks and avoid indiscriminate git add .
or git add -A. Inspect the final staged diff for secrets, temporary files,
accidental artifacts and unrelated changes before committing.

## git.conflicts

Understand both sides of a merge. Resolve trivial in-scope conflicts without
losing intended behavior. Avoid blanket side selection. Ask about ambiguous
functional or architectural choices and rerun relevant checks.

## git.pullrequest

Use the repository template and a concise English title. Briefly explain purpose,
motivation, changes, verification, risks, breaking changes and migrations. Link
relevant issues or tasks.

## git.review

Prioritize defects and regressions. Assess security, performance, maintainability
and test gaps. Order findings by severity, distinguish blockers from suggestions,
cite files and lines and suggest fixes where possible. Skip style issues already
covered by tooling.
