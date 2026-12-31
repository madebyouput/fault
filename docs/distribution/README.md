# Distribution plan for ouput fault_ 0.1.0

Researched on 2026-12-31. All external URLs cited in this folder were accessed that day. **Nothing here has been published**, and no account was created or logged into. "Not documented" means the official page consulted did not say.

The repository was changing while this was written (other work in `src/`, `scripts/` and `examples/`). Re-check file references before applying a proposal.

## Before the first npm publish

A published `name@version` can never be changed or reused, so these go first.

1. **Own the scope.** Create the free npm organization `madebyouput`. The registry showed no such scope and no `@madebyouput/fault` package, which does not prove the name is free. If it is taken, the package name changes everywhere.
2. **Add `mcpName`** to `package.json`: `"mcpName": "io.github.madebyouput/fault"`. The MCP Registry reads it from the published npm package. Without it, registry listing waits for another npm version.
3. **Add `publishConfig`**: `"publishConfig": { "access": "public" }`. Do not set `provenance: true` there. Provenance needs a supported CI, so a local publish would likely fail.
4. **Set the version** to `0.1.0` in `package.json` and `package-lock.json`.
5. **Fix the text that ships.** `README.md` is the npm and Marketplace page. It still says "development build" and tells readers to clone and `npm pack`. `docs/` and `CHANGELOG.md` ("Unreleased") need the same pass.
6. **Keep `repository.url`** exactly `git+https://github.com/madebyouput/fault.git`. It already matches. Provenance and trusted publishing require it.
7. **Add the publish workflow** ([npm.md](npm.md#publish-workflow)).
8. **Add the plugin manifests** if the `v0.1.0` tag should carry them ([agent-plugins.md](agent-plugins.md)).

### Can the first publish use Trusted Publishing?

**No.** A trusted publisher can only be configured on a package that already exists. It does not have to be a laptop publish either:

| Route for the first version | Token | Provenance on it |
| --- | --- | --- |
| **Recommended:** CI runs `npm stage publish --provenance`, a maintainer approves with 2FA | Short-lived **stage-only** token, deleted after | Expected. Not yet exercised |
| Publish `0.1.0-rc.0` by hand with 2FA, configure trusted publishing, release `0.1.0` from CI | None | Not on the rc, yes on `0.1.0` |
| `npm publish` of `0.1.0` by hand with 2FA | None | No |

npm documents that staging can create a new package, including with a stage-only token. The package page first appears as a public `0.0.0-stage` placeholder. Details and caveats: [npm.md](npm.md).

A new trusted publisher configuration **expires unless it publishes successfully within 2 days**. On the recommended route, configure it just before the next release, not right after 0.1.0.

## Summary

| Channel | Verdict | What is missing | Page |
| --- | --- | --- | --- |
| npm | Ready after the list above | Organization, 2FA, `mcpName`, version, workflow | [npm](npm.md) |
| GitHub Releases | Ready after tag `v0.1.0` | Decide on upstream tags. Attach no assets (see Gemini) | [releases](github-releases.md) |
| GitHub Actions Marketplace | Ready after X | Developer Agreement, 2FA, name check. Branding optional | [actions](github-actions-marketplace.md) |
| MCP Registry | Ready after npm publish with `mcpName` | `server.json`, publish from Actions (org namespace) | [mcp](mcp-registry.md) |
| skills.sh | Ready after npm publish | Discovery already works. Listing follows installs | [skills](skills-sh.md) |
| VS Code Marketplace | Ready after X | Publisher, icon, README | [vscode](vscode-openvsx.md) |
| Open VSX | Ready after X | Eclipse account, agreement, namespace | [vscode](vscode-openvsx.md#open-vsx) |
| Claude Code (own marketplace) | Ready after manifests | Two JSON files | [plugins](agent-plugins.md) |
| Anthropic directory | Ready after X | Paid claude.ai plan, icon, review | [plugins](agent-plugins.md) |
| Codex (repo marketplace) | Ready after manifests | `plugin.json`, marketplace file | [plugins](agent-plugins.md) |
| OpenAI plugin directory | Ready after X | Verified identity, review. Skills-only | [plugins](agent-plugins.md) |
| Antigravity | Ready after manifest | Marketplace uses a partner intake form | [plugins](agent-plugins.md) |
| Cursor | Ready after manifest | Manual marketplace review | [plugins](agent-plugins.md) |
| Gemini CLI | Ready after manifest | Audience narrowed to enterprise and paid API | [gemini](gemini-opencode.md) |
| OpenCode | Skills work today | No registry to publish to | [opencode](gemini-opencode.md#opencode) |
| Homebrew, own tap | Ready after npm publish | Tap repository, formula | [packages](package-managers.md) |
| homebrew-core | NOT APPLICABLE now | Notability and fork rules | [packages](package-managers.md) |
| Scoop, own bucket | Needs product work or testing | Manifest untested | [packages](package-managers.md) |
| Scoop main bucket | NOT APPLICABLE now | 500 stars and 150 forks | [packages](package-managers.md) |
| WinGet | NOT APPLICABLE | No installer or standalone executable | [packages](package-managers.md) |

## Blockers

1. The npm organization does not exist or is not yet confirmed as yours.
2. `mcpName` is absent and the version is `0.1.0-dev.0`.
3. There is no publish workflow, so there is no route to provenance.
4. Publication needs explicit approval ([AGENTS.md](../../AGENTS.md)).

## Release runbook

Steps marked **H** need a person (account, 2FA, agreement or approval).

### 0. One-time setup

1. **H** npm account at <https://www.npmjs.com/signup>. Profile picture, **Account**, **Enable 2FA**, add a security key and store the recovery codes.
2. **H** Profile picture, **Add an Organization**, name `madebyouput`, "Unlimited public packages" (free).
3. **H** GitHub repository, **Settings**, **Releases**, **Enable release immutability**.
4. **H** GitHub repository, **Settings**, **Environments**, create `release` with a required reviewer.

### 1. Repository changes (pull request)

Apply the list above, plus `server.json` and `publish-mcp.yml`. Then:

```sh
npm ci --ignore-scripts
npm run verify
npm run test:package
npm run demo
npm pack --dry-run --ignore-scripts
```

### 2. npm

1. **H** npm, **Access Tokens**, **Generate New Token**. Permission **Read and write (stage only)**, packages and scopes limited to `@madebyouput`, shortest expiry. Leave **Bypass 2FA** unchecked.
2. **H** Store it as environment secret `NPM_STAGE_TOKEN` in `release`.
3. **H** Tag the reviewed commit and start the workflow:

   ```sh
   git tag -a v0.1.0 -m "ouput fault_ 0.1.0"
   git push origin v0.1.0
   gh workflow run publish.yml --repo madebyouput/fault --ref v0.1.0
   ```

4. **H** Inspect the staged tarball, then approve with 2FA:

   ```sh
   npm login
   npm stage list @madebyouput/fault
   npm stage download <stage-id>
   npm stage approve <stage-id>
   ```

5. Wait for the publish-time scan (typically about 5 minutes, sometimes 15 or more). Check `npm view @madebyouput/fault@0.1.0` and `npm audit signatures` in a scratch project.
6. **H** Delete the token and the secret. Package **Settings**, **Publishing access**, **Require two-factor authentication and disallow tokens**.

### 3. GitHub release and Actions Marketplace

1. **H** Accept the GitHub Marketplace Developer Agreement (organization owner).
2. **H** Open `action.yml` on GitHub, **Draft a release**, pick tag `v0.1.0`, tick **Publish this Action to the GitHub Marketplace**, choose a category, **Publish release**. Attach no assets.

### 4. MCP Registry

```sh
gh workflow run publish-mcp.yml --repo madebyouput/fault --ref v0.1.0
curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.madebyouput/fault"
```

### 5. Agent channels

1. Smoke test: `npx skills add madebyouput/fault --skill fault` in an empty Git project.
2. Smoke test the Claude Code, Codex and Antigravity installs ([plugins](agent-plugins.md)).
3. **H** Optional: add the GitHub topic `gemini-cli-extension`.
4. **H** Optional directory submissions: Anthropic, OpenAI, Cursor, Antigravity.

### 6. Editor extension

**H** Create the publisher, upload the VSIX, then repeat on Open VSX ([vscode](vscode-openvsx.md)).

### 7. Homebrew tap

**H** Create `madebyouput/homebrew-tap` with the formula, using the published tarball's SHA-256.

### Every later release

Bump the version in `package.json`, the lockfile, `server.json` (two places) and every plugin manifest. **H** Before the first trusted publish, run:

```sh
npm trust github @madebyouput/fault --repo madebyouput/fault --file publish.yml --env release --allow-stage-publish
```

Publish within 2 days, approve the stage with 2FA, then create the GitHub release and rerun the MCP workflow.
