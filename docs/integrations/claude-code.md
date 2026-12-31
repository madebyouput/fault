# Claude Code

Install Fault in a trusted project. The package is not on npm yet, so build an archive from a [reviewed checkout](../../README.md#check-a-project):

```sh
npm install --save-dev --ignore-scripts /path/to/madebyouput-fault-0.1.0.tgz
node node_modules/@madebyouput/fault/dist/cli.js doctor
```

Never run `npx fault`. That npm name belongs to an unrelated package.

## Skill

Copy it from the installed package so it matches the CLI. Check for an existing copy first.

```sh
mkdir -p .claude/skills
cp -r node_modules/@madebyouput/fault/skills/fault .claude/skills/
```

## MCP

`.mcp.json` in the project root:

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

Start `claude` in the project root and approve the server when asked. Confirm with `claude mcp list`. The [MCP tools](../integrations.md#read-saved-runs-through-mcp) only read saved runs. Checks go through the CLI, so Claude Code asks before running project code unless you have allowed it.

## Try it

> /fault Audit my uncommitted changes. Fix each finding without weakening a check, rerun the tests and list anything left open.

## What was verified

On 2026-12-31 with Claude Code 2.1.358 on Windows, without credentials or model calls:

- `claude mcp list` accepted `.mcp.json` and showed `fault` as pending approval.
- With approval recorded in a throwaway config directory, it showed `Connected`. It used protocol 2026-07-28 and requested the tool list.

Not verified: skill discovery from `.claude/skills`, a model choosing the skill or a tool, a tool call from Claude Code, and the approval prompts.
