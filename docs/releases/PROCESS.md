# Release process

One release is one reviewed commit on `main`, one tag, one npm version and one GitHub release with the same number. A published npm version cannot be replaced.

## Prepare

1. Set the version with `npm version X.Y.Z --no-git-tag-version`, then update `server.json` (two fields), `plugin.json`, `.claude-plugin/plugin.json`, `gemini-extension.json` and the `ref` in `.agents/plugins/marketplace.json`.
2. Add a `## ouput fault_ X.Y.Z` section to `CHANGELOG.md` and write `docs/releases/X.Y.Z.md`.
3. Run the checks from a clean clone.

```sh
npm ci --ignore-scripts
npm run release:check
npm run verify
npm run test:package
npm run demo
npm publish --dry-run --access public
```

4. Merge to `main` and wait for a green Verify run on that commit.

## Publish

1. Tag the commit and push the tag: `git tag -a vX.Y.Z -m "ouput fault_ X.Y.Z"` and `git push origin vX.Y.Z`.
2. Run the Publish workflow from the tag. It refuses a tag that does not match the package, a commit outside `main`, a commit without a green Verify run and a version already on npm. It then repeats the tests and stages the package with provenance.
3. A maintainer downloads the staged tarball, compares its SHA-256 with the job summary and approves it with 2FA.
4. Install the published version in an empty project and run `npx @madebyouput/fault demo` and `npm audit signatures`.
5. Publish the GitHub release from the tag without extra assets, then run the MCP workflow.

Account setup and the first release are described in the [distribution plan](../distribution/README.md).

## Correct a bad release

1. Do not move the tag or reuse the number. Prepare a patch release.
2. Warn users of the bad version: `npm deprecate @madebyouput/fault@X.Y.Z "Use X.Y.Z+1: reason"`.
3. If the previous release is safer, point `latest` to it: `npm dist-tag add @madebyouput/fault@PREVIOUS latest`.
4. Unpublish only for leaked secrets or malicious content, within npm's 72-hour window. Rotate the secret either way.
5. Edit the GitHub release notes to name the problem and the fixed version. For a vulnerability, publish an advisory.

## Maintenance

- **Weekly:** triage new issues. Reproduce before labeling a bug.
- **Monthly:** update pinned dependencies and actions, run `npm audit`, rerun the package tests with the current pnpm and npm.
- **Each Node, Vitest or Jest major:** run the matrix before claiming support.
- **Each release:** rerun the benchmark when detection, ordering or mutation code changed, and keep the old results.
- Fixes go to the latest 0.x minor. Older minors receive no backports during 0.x.
