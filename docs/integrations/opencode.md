# OpenCode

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

OpenCode also reads `.opencode/skills` and `.claude/skills`. Keep one copy.

## MCP

`opencode.json` in the project root, for OpenCode 1.x:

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

OpenCode started this server without a trust step, so open only projects you trust. Confirm with `opencode mcp list`. The [MCP tools](../integrations.md#read-saved-runs-through-mcp) only read saved runs. Checks go through the CLI. To be asked before each command, set [`"permission": { "bash": "ask" }`](https://opencode.ai/v1/docs/permissions/).

## Try it

> Load the fault skill and compare runs MC-LEFT and MC-RIGHT. Tell me which outcomes changed and whether the configuration and seed match.

## What was verified

On 2026-12-31 with OpenCode 1.19.6 on Windows, without credentials or model calls:

- `opencode mcp list` showed `fault` as connected. It negotiated protocol 2025-11-25 and requested the tool list.
- `opencode debug skill` found `fault` in `.agents/skills`.
- `opencode debug config` accepted the permission setting.

Not verified: the newer `mcp.servers` configuration format, a model choosing the skill or a tool, a tool call from OpenCode, and the permission prompt itself.
