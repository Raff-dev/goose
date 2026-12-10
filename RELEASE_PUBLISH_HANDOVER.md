# Goose releases

Goose publishes `llm-goose` to PyPI and `@llm-goose/dashboard-cli` to npm.
The GitHub Actions **Release** workflow (`.github/workflows/release.yml`) uses
Trusted Publishing through GitHub OIDC. No npm or PyPI token is required by this workflow.

## Trusted Publisher configuration

Configure each registry to trust these exact values:

| Field | Value |
| --- | --- |
| GitHub owner | `Raff-dev` |
| Repository | `goose` |
| Workflow filename | `release.yml` |
| GitHub environment | `release` |

- **npm:** open the settings for `@llm-goose/dashboard-cli`, add GitHub Actions
  under Trusted Publishing, and allow direct publication with `npm publish`.
- **PyPI:** open the Publishing settings for `llm-goose` and add a GitHub publisher.
- **GitHub:** configure environment `release` to allow only the `main` branch,
  with Rafał as a required reviewer. The reviewer must be able to approve a run
  that they initiated; do not enable prevention of self-review for a single-maintainer release.

A registry may require interactive sign-in or 2FA when registering its publisher.
A new npm trusted-publisher configuration must complete its first publication within
its activation window; check the current npm UI for its expiry.

The build job has no OIDC permission. Only the two publication jobs use the protected
`release` environment and `id-token: write`. They publish the artifacts from the same
workflow run, without rebuilding source code or executing package lifecycle scripts.
GitHub-hosted Ubuntu runners perform all jobs. Action dependencies are pinned to commit SHAs.

## Prepare a version

Work on a feature branch, review the changes, and merge the version metadata into `main`:

```bash
uv version --bump minor
cd web
npm version minor --no-git-tag-version
cd ..
```

Commit `pyproject.toml`, `uv.lock`, `web/package.json`, and `web/package-lock.json`.
The Python and npm packages must declare the same exact stable version, including
both lockfiles. If these files already declare the desired version, do not bump them again.

## Verify and publish

1. Open **GitHub Actions → Release → Run workflow** and select `main`.
2. Enter the exact committed version (for example `0.3.0`). Keep `dry_run` enabled.
3. Confirm that the build job succeeds and inspect the Python and npm artifacts.
4. Run **Release** again for the same version with `dry_run` disabled and target `both`.
5. Approve both publication jobs in the `release` environment.
6. Confirm the new version is available on both registry package pages.

Every run validates package and lockfile versions, runs backend tests and frontend
regression tests, builds both packages, checks Python distributions, and inspects the npm
package contents before uploading artifacts. A dry run performs all these checks without
requesting publication approval or publishing anything.

Only `main` can run the build job. Releases are serialized; a new request does not cancel
an active release. `npm` and `pypi` are separate target options so a failed registry can
be retried after the other has succeeded. Use the same version and commit for a partial
retry. Published versions are immutable: the workflow deliberately fails rather than
silently accepting an existing registry version.

The workflow publishes the version already committed in source; it does not change
version files, create commits, merge pull requests, or create release tags.

## Local preflight and manual publication

`make release-preflight` runs backend tests, builds the Python package, checks distributions,
builds the dashboard and CLI, and runs `npm pack --dry-run`. It does not publish or bump versions.

The Makefile also provides local authenticated publication commands:

- `make pub-front VERSION_BUMP=minor`: bumps, builds, and publishes npm.
- `make pub-back VERSION_BUMP=minor`: bumps, builds, and publishes PyPI.
- `make pub-minor`: executes both local publication commands.

These local commands require npm authentication and a `.pypirc` respectively.
They are distinct from the OIDC workflow and always bump versions before uploading.
Do not use them to retry a version that has already been prepared. Credential files
remain ignored by Git and must never be committed.

## References

- [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)
- [PyPI publisher configuration](https://docs.pypi.org/trusted-publishers/adding-a-publisher/)
- [PyPI publishing workflow](https://docs.pypi.org/trusted-publishers/using-a-publisher/)
