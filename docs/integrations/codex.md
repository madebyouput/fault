# Codex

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

`.codex/config.toml` in the project root:

```toml
[mcp_servers.fault]
command = "node"
args = ["node_modules/@madebyouput/fault/dist/cli.js", "mcp"]
```

Codex ignores this file until you trust the project. Start Codex at the project root and confirm with `codex mcp list`. The [MCP tools](../integrations.md#read-saved-runs-through-mcp) only read saved runs. Checks go through the CLI, so Codex asks before running project code unless you have allowed it.

## Try it

> $fault Check whether our tests would catch a coupon rejected at its exact deadline. Use rule C1 in SPEC.md. Do not change the code. Report the control and the MC ID.

## What was verified

On 2026-12-31 with codex-cli 0.179.0 on Windows, without credentials or model calls:

- `codex mcp list` showed no server before the project was trusted and `fault` as enabled afterwards.
- `codex app-server` connected over protocol 2026-07-28, listed the four tools and completed a `fault_explain` call.
- Its skill list included `fault` from `.agents/skills`.

Not verified: a model choosing the skill or a tool, and Codex's approval prompts.
