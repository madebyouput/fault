# Gemini CLI

Google moved free, Pro and Ultra accounts to [Antigravity CLI](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/). This guide applies if your account still uses Gemini CLI.

Install Fault in a trusted project. The package is not on npm yet, so build an archive from a [reviewed checkout](../../README.md#check-a-project):

```sh
npm install --save-dev --ignore-scripts /path/to/madebyouput-fault-0.1.0.tgz
node node_modules/@madebyouput/fault/dist/cli.js doctor
```

Never run `npx fault`. That npm name belongs to an unrelated package.

## Skill

Copy it from the installed package so it matches the CLI. Check for an existing copy first.

```sh
mkdir -p .agents/skills
cp -r node_modules/@madebyouput/fault/skills/fault .agents/skills/
```

## MCP

`.gemini/settings.json` in the project root:

```json
{
  "mcpServers": {
    "fault": {
      "command": "node",
      "args": ["node_modules/@madebyouput/fault/dist/cli.js", "mcp"]
    }
  }
}
```

Gemini CLI disables MCP servers in untrusted folders. Trust the folder, start `gemini` in the project root and confirm with `gemini mcp list` and `gemini skills list`. The [MCP tools](../integrations.md#read-saved-runs-through-mcp) only read saved runs. Checks go through the CLI, so Gemini CLI asks before running project code unless you have allowed it.

## Try it

> Use the fault skill to explain the latest saved run. Do not execute tests. List unfinished work separately from failures.

## What was verified

On 2026-12-31 with Gemini CLI 0.70.0 on Windows, without credentials or model calls:

- `gemini mcp list` showed `fault` as disabled in an untrusted folder and `Connected` after trusting it in a throwaway home. It negotiated protocol 2025-11-25.
- `gemini skills list` showed `fault` as enabled from `.agents/skills`.

Not verified: a model choosing the skill or a tool, a tool call from Gemini CLI, and the confirmation prompts.
