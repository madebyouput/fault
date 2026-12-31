# Cursor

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

Cursor also reads `.cursor/skills`. Keep one copy.

## MCP

`.cursor/mcp.json` in the project root:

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

Open the project root as the workspace and check that `fault` is enabled in the MCP settings. The server reads runs from its working directory. If it reports a missing run that exists, its working directory is not the project root. The [MCP tools](../integrations.md#read-saved-runs-through-mcp) only read saved runs. Checks go through the CLI in the terminal.

## Try it

> Use the fault skill to check my last commit with the quick profile. Report the run ID, the verdict and any skipped work.

## What was verified

**Nothing in Cursor itself.** It was not installed on the test machine. The paths and configuration follow its [MCP](https://docs.grok.com/build/agents-window/mcp) and [skills](https://docs.grok.com/build/agents-window/skills) documentation, read on 2026-12-31. The server itself was [tested with official MCP clients](../integrations.md#protocol-versions).
