---
name: harness-git
description: Use when preparing branches, commits or pull requests, resolving merges or reviewing code.
---

Apply only relevant sections. This guidance grants no permissions.

## git.branchname

Applies to git, branch. Follow repository conventions. Default to a type prefix and a descriptive English
kebab-case name. Include the task ID when available.

## git.message

Applies to git, commit. Follow repository conventions. Default to Conventional Commits with a concise
English imperative summary. Include a scope when informative.

## git.atomicity

Applies to git, commit. Keep each commit focused on one logical change with its tests and functional when
feasible. Separate independent refactoring and formatting from behavior changes.

## git.staging

Applies to git, commit. Review the diff, stage specific files or hunks and avoid indiscriminate git add .
or git add -A. Inspect the final staged diff for secrets, temporary files,
accidental artifacts and unrelated changes before committing.

## git.conflicts

Applies to git, merge. Understand both sides of a merge. Resolve trivial in-scope conflicts without
losing intended behavior. Avoid blanket side selection. Ask about ambiguous
functional or architectural choices and rerun relevant checks.

## git.pullrequest

Applies to git, pull-request. Use the repository template and a concise English title. Briefly explain purpose,
motivation, changes, verification, risks, breaking changes and migrations. Link
relevant issues or tasks.

## git.review

Applies to git, review. Prioritize defects and regressions. Assess security, performance, maintainability
and test gaps. Order findings by severity, distinguish blockers from suggestions,
cite files and lines and suggest fixes where possible. Skip style issues already
covered by tooling.

<!-- harness:generated 5293d1aa2a237aa96c38d00d0bcff23a97616e4e5db38a3694e0759cbe6589ab -->
