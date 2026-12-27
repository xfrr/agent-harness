# Standalone releases

A release includes the CLI, shared Core, profiles, adapters, example consumer
and locked runtime dependencies. Use Node.js 22 or later, Bash and /usr/bin/tar
on macOS or Linux. No Git checkout, npm install or network connection is
required on the target machine. Keep one installation per OS user.

For signed GitHub assets and explicit update checks, see the
[hosted distribution guide](github-releases.md).

## First install

Use a trusted archive and verify its SHA-256 against a trusted release record.
A matching checksum detects changes. It does not authenticate the publisher.
Treat previews as code execution because they run the candidate's smoke tests.
Keep the archive and checksum together. In their directory, run the following
after verifying the expected digest independently.

```bash
(
  set -eu
  file=agent-harness-1.0.0.tgz
  shasum -a 256 -c "$file.sha256"
  digest=$(cut -d' ' -f1 "$file.sha256")
  bootstrap=$(mktemp -d)
  tar -xzf "$file" -C "$bootstrap"
  mkdir -p "$HOME/.local/share"
  node "$bootstrap/package/cli/harness.mjs" self install "$file" \
    --sha256 "$digest" --prefix "$HOME/.local/share/agent-harness" --apply
)
export PATH="$HOME/.local/share/agent-harness/bin:$PATH"
hash -r
harness --version
harness self status
```

On Linux, sha256sum -c can replace shasum -a 256 -c. Save the PATH export in
your Bash startup file for future shells. The temporary bootstrap directory can
be discarded. If you already have the development CLI, use `harness self install`
directly with the same arguments. Choose a new directory outside repositories
under a user-owned parent without group or public write access. Omit --apply
for a preview. Setup is a separate step. See [onboarding](setup.md).

## Moving from a development link

Keep the existing link until the standalone installation has been checked.
Use `command -v harness` and `harness self status` to identify the active copy.
The standalone default store is PREFIX/memory, and private preferences are
read from PREFIX/local/preferences.md. Neither is included in release archives.

To retain existing registrations, set HARNESS_MEMORY_HOME to the **original**
absolute store path in the trusted environment for both the CLI and clients.
For the checkout default, that is the sibling .agent-harness-memory-UID
directory. Preserve HARNESS_MEMORY_USER if configured. Moving the store changes
integration bindings. Transfer private preferences separately only within the
same user's private storage. No update copies data between identities.

From an authorized project, preview `harness update --dry-run` with the new
launcher, then use `harness update` to refresh managed client paths once.
For a pinned installation use the original root and --agent NAME. Run
`harness doctor --all` and restart clients. Later standalone releases keep
the same launcher. The development command `npm run uninstall:cli` only
removes its own checkout link.

## Controlled updates

```bash
harness self status
harness self update "$archive" --sha256 "$trusted_digest"
harness self update "$archive" --sha256 "$trusted_digest" --apply
harness doctor --all
harness self rollback
harness self rollback --apply
```

These local commands use an archive and never contact GitHub. The stable channel accepts numeric
MAJOR.MINOR.PATCH with no leading zeroes, pre-release tags or build metadata.
A normal update must increase the version in the same major line. For major
zero it must stay in the same minor line. Install a new major separately.
The launcher, configuration readers, memory, registry and integration format
declarations must match the installed compatibility contract.

The manager checks the archive digest, layout, package identity, version,
format contract and basic CLI operations before activation. It records file
content digests and rejects changed release trees during management operations.
This is not protection against another process with the same user privileges.
The private launcher reads one atomic state snapshot per process. Running
sessions keep their original code until restarted. Rollback swaps the active
and previous versions. Older directories remain available on disk. A stale
.update.lock requires manual inspection after confirming no manager is active.
Client settings, shared files, memory and project configuration have separate
lifecycles. Rollback only switches code. Use `harness restore` for client edits.

## Project compatibility

Configuration schema 1 remains readable. New projects use schema 2 with
`requires: 1.0.0`, a minimum compatible stable CLI version in the same major
line. A newer minimum blocks older clients, including after rollback. Check
requirements before switching. Unknown schemas and fields are rejected.
Manifest, rule front matter and memory versions are independent.

```bash
harness migrate --project /work/app
harness migrate --project /work/app --apply
harness check --project /work/app
harness migrate --project /work/app --to 1 --apply
```

The last command is optional and reverses the default migration. A custom
minimum cannot be silently removed. Migration validates settings before and
after conversion, preserves YAML comments where supported and may normalize
formatting. Review the project diff in version control. It never syncs
instructions. Upgrade all readers before committing schema 2. CLI releases
before 1.0.0 only understand schema 1.

## Building the archive

Use a trusted checkout with the runtime files tracked by Git. Run npm ci to
populate the npm cache, then run `npm run release`. The build stages selected
sources, installs dependencies offline from the lockfile with scripts disabled
and packs them into dist alongside a checksum. The build uses working tree
contents, so review local edits. Run validation and tests before distributing.
Use matching package and lockfile versions and record changes in the changelog.
A patch fixes compatible behavior, a minor release adds compatible features,
and breaking changes require a new major version.
