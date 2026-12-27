# GitHub releases

The hosted channel uses GitHub.com, Node.js 22 or later, Bash, /usr/bin/tar
and an authenticated GitHub CLI with `gh attestation verify` support. The
[offline channel](releases.md) remains available. No agent session, hook or
ordinary CLI command polls GitHub.

## Install from a trusted repository

Choose the repository and stable tag explicitly. Substitute the canonical
owner, repository and a published tag in the examples. If Harness already has
the GitHub commands, install with one command under an existing private parent.

```bash
harness self install --repo OWNER/NAME --tag v1.1.0 --prefix "$HOME/agent-harness" --apply
export PATH="$HOME/agent-harness/bin:$PATH"
```

For a new machine, use a trusted copy of install.mjs. Run
`node install.mjs OWNER/NAME v1.1.0` to install into the default user directory.
To obtain and authenticate the installer from a release, run the following
block in Bash. Only continue if the verification succeeds.

```bash
(
  set -eu
  repo=OWNER/NAME
  tag=v1.1.0
  cd "$(mktemp -d)"
  gh release download "$tag" --repo "$repo" -p install.mjs -p provenance.jsonl
  commit=$(gh api "repos/$repo/commits/$tag" --jq .sha)
  gh attestation verify install.mjs --repo "$repo" --bundle provenance.jsonl \
    --signer-workflow "$repo/.github/workflows/release.yml" \
    --source-ref refs/heads/main --source-digest "$commit" --deny-self-hosted-runners
  node install.mjs "$repo" "$tag"
)
export PATH="$HOME/.local/share/agent-harness/bin:$PATH"
hash -r
harness self status
```

Save the appropriate PATH export in your shell startup file. Neither installer
edits shell profiles or agent settings. Use a new destination outside projects.
Read the [transition guide](releases.md#moving-from-a-development-link) before
switching from a linked checkout with existing private memory.

## Check for updates

```bash
harness self check
harness self check --json
harness self update --tag v1.2.0
harness self update --tag v1.2.0 --apply
```

A hosted build remembers its repository. For a development checkout or an
offline build supply --repo OWNER/NAME. An explicit repository overrides the
default trust source. Use only a repository you trust. The check command reads
release metadata, skips drafts and prereleases, and reports the current version,
highest stable version and highest newer SemVer-compatible version. A null
update means no candidate. The check does not authenticate or download assets.
Failures return exit code 2.

Preview and apply each verify an exact release independently. They require a
signed provenance bundle matching the archive, repository, release workflow,
main ref and tag commit on a GitHub-hosted runner. Package name, embedded source
and version must agree. The existing release manager then checks format
compatibility and runs candidate smoke tests. Review the source before preview.
There is no automatic fallback to unsigned files. Use `harness self rollback
--apply` to switch back after an update.

## Maintainer setup

Use main as the protected default branch. Configure a protected release
environment with required reviewers and restrict deployment to main. Enable
Actions and artifact attestations. The branch can be prepared even when
GitHub blocks PR creation by Actions. Check repository plan support for attestations.
Use immutable releases where available. No long-lived signing key is needed.
Review the pinned action commits when upgrading workflows.

CI runs on pull requests, pushes to main and release dispatches. It runs the
test suite, validation, shared file checks, token budgets, regression evaluation
and a standalone installation on Linux and macOS. Publication requires an
explicit **Release** workflow dispatch on main.

1. Choose **preview** to inspect the proposed version and notes.
2. Choose **prepare** to push a release branch. If Actions cannot open the
   version PR, follow the link in the workflow summary to open it. Review
   package.json, package-lock.json and CHANGELOG.md. Merge using a
   `chore(release)` title. A token-created PR may require manual checks.
3. Choose **publish** after merge. The workflow rechecks the proposal against
   full history, blocks stale notes, builds from the reviewed commit, signs
   the archive, checksum and installer together using GitHub artifact
   attestations, verifies each subject and creates a GitHub Release with
   the bundle. Existing tags and obsolete main commits block publication.
   Inspect any draft left by an interrupted upload before retrying.

For local review use `npm run release:plan`. Add `-- --apply` to write the
three proposal files in a clean working tree. Use `-- --verify` to print
the release body after preparation. The baseline is the highest merged stable
vX.Y.Z tag, or the commit introducing the package version before the first
hosted release. Keep tags and full history available. A breaking marker or
BREAKING CHANGE footer increments major, feat increments minor, and fix, perf
or revert increments patch. Other commits are omitted. The largest change
wins. Review the generated notes for sensitive content and required migration
work. If another releasable commit lands, regenerate from the previous release
metadata before publication.

See [GitHub artifact attestations](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations)
and [verification options](https://cli.github.com/manual/gh_attestation_verify).
