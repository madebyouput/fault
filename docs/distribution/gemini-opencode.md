# Gemini CLI and OpenCode

Access date: 2026-12-31.

## Gemini CLI

**Verdict: ready after one manifest. Low priority.**

Sources:

- <https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/>
- <https://github.com/google-gemini/gemini-cli> (`README.md`, `docs/extensions/reference.md`, `docs/extensions/releasing.md`)

### Is it still the product?

Partly. Since **June 18, 2026**, free, Google AI Pro and Ultra users are on **Antigravity CLI**. Gemini CLI remains for Gemini Code Assist Standard and Enterprise and paid API keys, and its README says it is not tuned for Gemini 4. New users are best served by [Antigravity](agent-plugins.md#antigravity).

### Manifest, `gemini-extension.json` at the root

```json
{
  "name": "fault",
  "version": "0.1.0",
  "description": "ouput fault_: check whether JavaScript or TypeScript tests catch a specific regression."
}
```

`skills/` is picked up automatically (both skills). `gemini extensions validate` (0.70.0) accepted a copy.

```sh
gemini extensions validate .
gemini extensions install https://github.com/madebyouput/fault
```

### Gallery

No submission. It indexes public repositories that have the topic `gemini-cli-extension` and the manifest at the root, crawling daily. It finds them through GitHub code search. Whether forks are included is not documented. **Human:** add the topic.

### Release assets

Installs and updates follow GitHub's "Latest" release. A single generic asset is used as the archive and must have the manifest at its root. Do not attach just the npm tarball ([releases](github-releases.md#assets)).

## OpenCode

**Verdict: skills work today. Publishing a package is NOT APPLICABLE**: OpenCode plugins are JavaScript modules, and Fault has no hook to offer there.

Sources:

- <https://opencode.ai/docs/skills/>
- <https://opencode.ai/docs/mcp-servers/>, <https://opencode.ai/v1/docs/mcp-servers/>
- <https://opencode.ai/v1/docs/ecosystem/>

### Skills

Read from `.opencode/skills/`, `.agents/skills/` and `.claude/skills/`, plus their user-level equivalents. The folder name is the ID. No manifest or registry.

```sh
npx skills add madebyouput/fault --skill fault -a opencode
```

### MCP

Two config formats are documented. The default docs show the newer one. The `opencode-ai` package on npm was 1.19.6, whose docs are under `/v1/`. Check the user's version.

OpenCode 1.x, `opencode.json`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "fault": {
      "type": "local",
      "command": ["node", "node_modules/@madebyouput/fault/dist/cli.js", "mcp"],
      "enabled": true
    }
  }
}
```

Newer format:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "fault": {
        "type": "local",
        "command": ["node", "node_modules/@madebyouput/fault/dist/cli.js", "mcp"]
      }
    }
  }
}
```

The newer docs say OpenCode probes for 2026-07-28 and falls back to `initialize`, so Fault's server should work. Neither snippet was run.

Optional (human): the ecosystem page accepts projects by pull request.
