# Plugins: Claude Code, Codex, Antigravity, Cursor

Access date: 2026-12-31.

**Verdict: own and repository marketplaces are ready once the manifests are added. Public directories need accounts and review.**

## One layout for all four

| File | Read by |
| --- | --- |
| `plugin.json` (Agent Plugins 1.0.0) | Codex, Antigravity, Cursor |
| `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` | Claude Code |
| `.agents/plugins/marketplace.json` | Codex marketplace |
| `.antigravity-plugin/plugin.json` | Only for an Antigravity Marketplace submission |

Skills come from the existing `skills/`. None of these files enters the npm package.

**The plugins ship skills only.** Fault's MCP server lives in the user's project and reads reports from its working directory, which a bundled plugin server cannot rely on. Public directories also restrict local MCP servers. Configure MCP per project (below).

## Claude Code

Sources: <https://code.claude.com/docs/en/plugins/manifest-reference>, <https://code.claude.com/docs/en/plugins/create-marketplace>, <https://code.claude.com/docs/en/plugins/publish>, <https://code.claude.com/docs/en/mcp>

`.claude-plugin/plugin.json`:

```json
{
  "name": "fault",
  "displayName": "ouput fault_",
  "version": "0.1.0",
  "description": "Check whether JavaScript or TypeScript tests catch a specific regression, inspect saved runs and replay them.",
  "author": { "name": "Ouput", "url": "https://ouput.lat" },
  "homepage": "https://github.com/madebyouput/fault#readme",
  "repository": "https://github.com/madebyouput/fault",
  "license": "MIT",
  "keywords": ["testing", "mutation-testing", "regression-testing", "agent-skills"]
}
```

`.claude-plugin/marketplace.json`. The `skills` entry installs only the `fault` skill:

```json
{
  "name": "ouput",
  "description": "ouput fault_ plugin",
  "owner": { "name": "Ouput", "url": "https://ouput.lat" },
  "plugins": [
    {
      "name": "fault",
      "source": "./",
      "description": "Verify that tests distinguish a specific regression.",
      "skills": ["./skills/fault"]
    }
  ]
}
```

Tested with Claude Code 2.1.358 in a throwaway config directory: `claude plugin validate --strict` passed, install succeeded and `plugin details` listed one skill, `fault`.

```sh
claude plugin validate --strict .
claude plugin marketplace add madebyouput/fault
claude plugin install fault@ouput
```

Bump `version` on every release, or users keep the old copy.

**Anthropic directory** (<https://claude.ai/directory/manage>, human): needs a paid claude.ai plan, a GitHub repository, a README, automated scan and policy review. Unverified organizations may not include hooks or a local MCP server. Run `claude plugin validate . --profile directory --strict`. The draft warned about a missing icon: add a square PNG of 512 to 2048 px at `.claude-plugin/icon.png` **before the first submission**, since the listing icon is set only once. `claude-plugins-official` does not take portal submissions.

## Codex and the OpenAI plugin directory

Sources: <https://developers.openai.com/plugins/build/plugins>, <https://developers.openai.com/plugins/deploy/submission>, <https://developers.openai.com/plugins/deploy/desktop-only>, <https://learn.chatgpt.com/docs/build-skills>, <https://learn.chatgpt.com/docs/extend/mcp>

`plugin.json` (repository root). Valid against the Agent Plugins 1.0.0 schema:

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "fault",
  "version": "0.1.0",
  "description": "Check whether JavaScript or TypeScript tests catch a specific regression, inspect saved runs and replay them.",
  "author": { "name": "Ouput", "url": "https://ouput.lat" },
  "homepage": "https://github.com/madebyouput/fault#readme",
  "repository": "https://github.com/madebyouput/fault",
  "license": "MIT",
  "keywords": ["testing", "mutation-testing", "regression-testing", "agent-skills"],
  "extensions": {
    "com.openai": {
      "requires_local_executor": true,
      "interface": {
        "displayName": "ouput fault_",
        "shortDescription": "Check what your tests miss",
        "longDescription": "Guides an agent to verify that JavaScript or TypeScript tests distinguish a specific regression, using a locally installed ouput fault_ CLI in a trusted Git repository. Runs project tests with your permissions. Use only on trusted code.",
        "developerName": "Ouput",
        "category": "Developer Tools",
        "capabilities": [],
        "websiteURL": "https://github.com/madebyouput/fault",
        "logo": "./brand/isotipo.png",
        "composerIcon": "./brand/isotipo.png"
      }
    }
  }
}
```

`.agents/plugins/marketplace.json`:

```json
{
  "name": "ouput",
  "interface": { "displayName": "Ouput" },
  "plugins": [
    {
      "name": "fault",
      "source": { "source": "url", "url": "https://github.com/madebyouput/fault.git", "ref": "v0.1.0" },
      "policy": { "installation": "AVAILABLE", "authentication": "ON_INSTALL" },
      "category": "Developer Tools"
    }
  ]
}
```

Tested with codex-cli 0.179.0 and an isolated `CODEX_HOME`, using a local `./` source in place of the Git one: `marketplace add` and `plugin add fault@ouput` succeeded. It copied **both** skills, since portable packages load all of `skills/`. The Git source cannot be tested until the tag exists.

```sh
codex plugin marketplace add madebyouput/fault
codex plugin add fault@ouput
```

**Public directory** (human, <https://platform.openai.com/plugins>): verify an individual or business identity, hold organization Owner or **Apps Management Write**, upload a ZIP, pick the developer identity, clear automated findings, submit, then publish after approval. `displayName` and `shortDescription` are limited to 30 characters and logos must be square and at least 48 px. Local (stdio) MCP submissions are limited to **approved partners**, so submit skills only. If the portal rejects `requires_local_executor`, the docs say to send the organization ID to an OpenAI representative. One ZIP should hold the manifest, `skills/` and the logo.

## Antigravity

Sources: <https://antigravity.google/docs/build-plugins>, <https://antigravity.google/docs/plugins>, <https://antigravity.google/schemas/v1/plugin.json>

With only the root `plugin.json`, `agy plugin validate --strict` (agy 1.6.4) passed with notes: it loads as a native plugin unless the Agent Plugins flag is on, and has no logo. Antigravity also installs from a GitHub repository or local folder.

**Marketplace** (human): a partner intake form, <https://forms.gle/2EX5RFYPoJe1UgxR9>. It wants `displayName`, `description`, `version`, `logo`, `suggestedPrompts`, `author` and a README. The portable schema rejects `logo` and `suggestedPrompts`, so add `.antigravity-plugin/plugin.json` (valid against the native schema):

```json
{
  "$schema": "https://antigravity.google/schemas/v1/plugin.json",
  "name": "fault",
  "displayName": "ouput fault_",
  "version": "0.1.0",
  "description": "Check whether JavaScript or TypeScript tests catch a specific regression, inspect saved runs and replay them.",
  "author": { "name": "Ouput", "url": "https://ouput.lat" },
  "homepage": "https://github.com/madebyouput/fault",
  "repository": "https://github.com/madebyouput/fault",
  "license": "MIT",
  "logo": "brand/isotipo.png",
  "suggestedPrompts": ["Use the fault skill to check whether our tests would catch this regression."]
}
```

With both files, `--strict` fails on one warning that the root file is ignored. The docs list this kind of warning for multi-tool repositories.

## Cursor

Sources: <https://docs.grok.com/build/agents-window/plugins>, <https://docs.grok.com/build/agents-window/reference/plugins>, <https://docs.grok.com/build/agents-window/skills>, <https://docs.grok.com/build/agents-window/mcp>, <https://cursor.com/marketplace/publish>

Observed on the access date: `cursor.com/docs` redirects to `docs.grok.com`, whose pages call the product "Grok Build", while the publish page still reads "Cursor Marketplace". Recheck naming before writing public copy.

- A root Agent Plugins `plugin.json` is accepted. Optional `.cursor-plugin/plugin.json` adds rules, hooks and a logo.
- Skills are read from `.agents/skills/` and `.cursor/skills/`.
- Local test: copy the plugin to `~/.cursor/plugins/local/fault` and reload.
- Marketplace (human): public Git repository, submit the link, **manual review** of every plugin. Team marketplaces need Teams or Enterprise.

Not validated here (no Cursor install was tested).

## MCP per project

Install `@madebyouput/fault` as a dev dependency first.

Claude Code, `.mcp.json`:

```json
{
  "mcpServers": {
    "fault": {
      "command": "node",
      "args": ["${CLAUDE_PROJECT_DIR:-.}/node_modules/@madebyouput/fault/dist/cli.js", "mcp"]
    }
  }
}
```

Codex, `.codex/config.toml` (trusted projects):

```toml
[mcp_servers.fault]
command = "node"
args = ["node_modules/@madebyouput/fault/dist/cli.js", "mcp"]
```

Cursor, `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "fault": {
      "command": "node",
      "args": ["${workspaceFolder}/node_modules/@madebyouput/fault/dist/cli.js", "mcp"]
    }
  }
}
```

Start the client at the project root: the server uses its working directory. None of these three snippets was run in a live client.
