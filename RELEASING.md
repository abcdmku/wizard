# Releasing

Changesets manages package versions. The [release workflow](.github/workflows/release.yml)
checks and packs the code before giving a separate publish job permission to
request a short-lived GitHub identity token. No npm token is required. Use
Node 22 or newer and pnpm 10 locally. Published packages support Node 20.

## Connect a package to GitHub Actions

Sign in as a maintainer with [two-factor authentication](https://docs.npmjs.com/configuring-two-factor-authentication/).
In the package's npm settings, open **Trusted publishing** and select **GitHub Actions**.
Check for an existing connection first. The settings for this repository are the same
for [core](https://www.npmjs.com/package/@openwizard/core/access),
[react](https://www.npmjs.com/package/@openwizard/react/access),
[devtools](https://www.npmjs.com/package/@openwizard/devtools/access) and the other public packages.

| Field | Value |
|---|---|
| Organization or user | `abcdmku` |
| Repository | `wizard` |
| Workflow filename | `release.yml` |
| Environment | Leave blank |
| Allowed actions | Enable **Allow npm publish** and **Allow npm dist-tag** |

Configure each package when it is ready to ship. A new connection expires
unless the first publish succeeds [within two days](https://docs.npmjs.com/trusted-publishers/).
The workflow uses GitHub-hosted runners and npm 11.21 or newer for dist-tag access.

## Before a release

1. Confirm the intended public packages and their trusted publishers.
2. Install with the locked toolchain and run the complete gate:

   ```bash
   pnpm install --frozen-lockfile
   pnpm release:check
   pnpm changeset status
   ```

   `release:check` builds the packages, runs typecheck/tests/lint, validates
   declarations and package metadata, checks the generated API/docs, builds the
   examples and docs site, and verifies the npm dry-run manifests and export
   targets for every non-private package under `packages/*`.
3. Review the API snapshots, generated docs, changelogs, package file lists and
   the release diff.

## Prerelease

Use a prerelease when consumers need to test the first public API before the
stable tag. Run this on a release branch, with the resulting version changes
reviewed and committed:

```bash
pnpm changeset pre enter next
pnpm changeset version
pnpm release:check
git diff --check
git add .changeset packages package.json pnpm-lock.yaml
git commit -m "chore: prepare next prerelease"
```

Skip `pre enter` when `.changeset/pre.json` already selects `next`. Check
`pnpm exec changeset publish-plan` against the intended packages and versions.
After verifying the release commit and trusted publishers, push the
commit to `v3`. Pushing the matching Git tag (for example, `v0.1.0-next.2`)
starts the release workflow at the tip of `v3`.
It reruns the release checks, packs the planned packages and publishes with
provenance under `next`. Changesets pushes the package tags. While
[npm scans the release](https://github.com/orgs/community/discussions/203413),
the workflow can wait up to ten minutes per package for `next` to update.
It advances `latest` only if it still points to an earlier prerelease in the same
series. If the wait expires, verify the registry tags and rerun the workflow's
`check` job and its dependents so Changesets builds a fresh publish plan.
If only npm permissions need fixing, correct the connection and retry the
failed job on the same commit.

## Stable release

When the prerelease is ready, leave prerelease mode, version the final release,
and run the same gate:

```bash
pnpm changeset pre exit
pnpm changeset version
pnpm release:check
git diff --check
git add .changeset packages package.json pnpm-lock.yaml
git commit -m "chore: prepare 0.1.0"
```

Review the version changes in a pull request to `main`. When the versioned
commit lands on `main`, the workflow publishes with provenance, pushes
package tags and creates GitHub releases.

For a normal stable release that is not exiting prerelease mode, leave the
pending changeset files in place. When they land on `main`, Changesets creates
or updates the release PR. Review and merge it to publish.

## Verify after publishing

Check the published versions and dist-tags from a clean checkout, then inspect
the registry metadata and install the packed packages in a small Node 20 ESM
and CommonJS consumer. Confirm the GitHub release/tag, tarball contents,
dependency/peer-dependency ranges, and npm provenance before announcing the
release.
