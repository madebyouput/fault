# npm

**Verdict: ready after the repository changes and two account steps.** Access date for all sources: 2026-12-31.

## Sources

| Topic | URL |
| --- | --- |
| Trusted publishing | <https://docs.npmjs.com/trusted-publishers> |
| `npm trust` (CLI 12) | <https://docs.npmjs.com/cli/v12/commands/npm-trust> |
| Staged publishing | <https://docs.npmjs.com/staged-publishing> |
| `npm stage` | <https://docs.npmjs.com/cli/v11/commands/npm-stage> |
| Staging can create packages (2026-10-02) | <https://github.blog/changelog/2026-10-02-npm-staged-publishing-now-supports-creating-new-packages/> |
| Unvalidated configurations expire (2026-10-02) | <https://github.blog/changelog/2026-10-02-unvalidated-npm-trusted-publishing-configurations-now-expire/> |
| End of bypass-2FA direct publishing (2026-12-14) | <https://github.blog/changelog/2026-12-14-npm-ending-bypass-2fa-direct-publishing-feb-28-2027-whats-next-ga/> |
| Access tokens | <https://docs.npmjs.com/about-access-tokens>, <https://docs.npmjs.com/creating-and-viewing-access-tokens> |
| 2FA | <https://docs.npmjs.com/requiring-2fa-for-package-publishing-and-settings-modification>, <https://docs.npmjs.com/configuring-two-factor-authentication> |
| Provenance | <https://docs.npmjs.com/generating-provenance-statements> |
| Scoped public packages | <https://docs.npmjs.com/creating-and-publishing-scoped-public-packages>, <https://docs.npmjs.com/creating-an-organization> |
| Unpublish policy | <https://docs.npmjs.com/policies/unpublish> |
| Scanning and dual-use metadata (2026-07-28) | <https://github.blog/changelog/2026-07-28-npm-publish-time-malware-scanning-and-dual-use-metadata/> |

## Requirements and eligibility

| Requirement | Fault today |
| --- | --- |
| npm account, and an organization for an organization scope | Not confirmed |
| Scoped packages default to private: use `--access public` | Add `publishConfig` |
| Publishing needs account 2FA, or a bypass-2FA token. Staging needs no 2FA, approving does | Account step |
| Trusted publishing: npm 11.5.1+, Node 22.14.0+, GitHub-hosted runner | Workflow needed |
| Staged publishing: npm 11.15.0+, Node 22.14.0+ | Workflow pins npm 12.2.3 |
| Provenance: public repository, supported CI, `id-token: write`, exact `repository.url` | Met except the workflow |

`@madebyouput/fault` returned 404 from the registry. The organization lookup returned "Scope not found" (an undocumented endpoint).

## Authentication rules in force

- Only granular tokens exist. Up to 50 packages or scopes each.
- **Stage-only** tokens cannot run `npm publish` (`E_STAGE_REQUIRED`).
- npm is *targeting* **February 28, 2027** to end direct publishing with bypass-2FA tokens and to expire them. The access-token doc still says January 2027. The changelog is newer. The recommended route uses neither.
- Since August 2026 bypass-2FA tokens cannot do account or governance actions.

## First publish

Trusted publishing cannot do it: the `npm trust` docs state "Package must exist". The staged publishing docs and the 2026-10-02 changelog say `npm stage publish` can create a new package with a local session or a granular token, including stage-only. npm publishes a public `0.0.0-stage` placeholder. The staged contents stay private until approval. Trusted publishing can be configured after the package is created.

Not documented: whether the placeholder can ever be removed, and whether a token scoped to the organization scope is enough for a package that does not exist yet. If the stage step fails on permissions, use one of the fallbacks in [README](README.md#can-the-first-publish-use-trusted-publishing). Do not widen the token to bypass 2FA.

A manual fallback needs a clean checkout and an explicit build, because `dist/` is ignored by Git and no `prepack` script builds it:

```sh
npm ci --ignore-scripts && npm run build && npm run test:package
npm publish --access public                 # 0.1.0 by hand, no provenance
npm publish --access public --tag next      # for 0.1.0-rc.0 instead
```

A prerelease needs an explicit `--tag`. Whether `latest` is also set when the very first version is a prerelease is not documented.

## Trusted publisher settings

On npmjs.com: package **Settings**, **Trusted publishing**.

| Field | Value |
| --- | --- |
| Organization | `madebyouput` |
| Repository | `fault` |
| Workflow filename | `publish.yml` (name only) |
| Environment | `release` |
| Allowed actions | stage publish only (the default for new configurations) |

- The first successful publish must happen within 2 days or the configuration expires.
- npm does not check the values when saved.
- The web docs allow up to 10 publishers per package. The `npm trust` CLI page says one. Treat one as safe.
- With `workflow_dispatch` or `workflow_call`, npm validates the calling workflow's name.
- Trusted publishing covers `publish`, `stage publish` and, if allowed, `dist-tag`. `npm stage approve` cannot use it.

## `package.json` proposal

```diff
-  "version": "0.1.0-dev.0",
+  "version": "0.1.0",
+  "mcpName": "io.github.madebyouput/fault",
+  "publishConfig": {
+    "access": "public"
+  },
```

Apply the version with `npm version 0.1.0 --no-git-tag-version` so the lockfile follows. `bin` maps both `fault` and `missedcase` to one file, which is what lets `npx @madebyouput/fault` resolve.

## Publish workflow

Proposed `.github/workflows/publish.yml`. Action pins are the ones `verify.yml` already uses.

```yaml
name: Publish
on: workflow_dispatch

permissions:
  contents: read

jobs:
  stage:
    runs-on: ubuntu-latest
    environment: release
    timeout-minutes: 20
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: '26.15.1'
          registry-url: https://registry.npmjs.org
          package-manager-cache: false
      - name: Require the tag that matches the package version
        run: test "$GITHUB_REF" = "refs/tags/v$(node -p 'require("./package.json").version')"
      - run: npm install -g npm@12.2.3
      - run: npm ci --ignore-scripts --no-audit --no-fund
      - run: npm run verify
      - run: npm run test:package
      - run: npm stage publish --provenance --access public
        env:
          # First release only. Delete this block after configuring trusted publishing.
          NODE_AUTH_TOKEN: ${{ secrets.NPM_STAGE_TOKEN }}
```

It stages and never publishes on its own, so approval stays with a person. `npm@12.2.3` requires Node `^22.22.2 || ^24.15.0 || >=26.0.0`.

## Validate locally

```sh
npm pkg get name version mcpName publishConfig repository.url bin
npm pack --dry-run --ignore-scripts
npm run test:package
```

On the current tree the dry run listed 92 files, 196 kB packed (version `0.1.0-dev.0`). `dist/cli.js` has an LF shebang. Staging with provenance cannot be exercised locally.

## Limitations

- Unpublish is possible within 72 hours if nothing depends on the package, later only under strict conditions. A version number is never reusable. Removing all versions blocks new ones for 24 hours.
- Publish-time scanning can delay availability or hold a package for review.
- `contentPolicy` and a `DISCLOSURE` file are required for "dual-use" security content, and the declaration cannot be removed later. A test verification tool does not appear to qualify. That is a judgment, not a documented ruling.
- `engines.node >= 24.12.0` excludes older Node releases.
