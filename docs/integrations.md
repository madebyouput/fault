# Connect ouput fault_ to developer tools

Use a trusted local Git root with Node.js 24.12+ and the [installed package](../README.md#install). In commands below, `fault` means `node node_modules/@madebyouput/fault/dist/cli.js`, or `node dist/cli.js` in the built fork. The legacy `missedcase` command, `missedcase.json`, `.missedcase/` directory and MC run IDs still work.

Agents should call that file instead of `npx fault`. Without a local install, npm resolves the bare name to an unrelated package.

One-screen guides: [Codex](integrations/codex.md) · [Claude Code](integrations/claude-code.md) · [Gemini CLI](integrations/gemini-cli.md) · [OpenCode](integrations/opencode.md) · [Cursor](integrations/cursor.md)

## Give an agent the public review task

Copy the reviewed [fault skill](../skills/fault/SKILL.md) from `skills/fault/` to one project directory below, keeping the filename `SKILL.md`. Check for existing copies before replacing one. These are client discovery paths. The local tests exercise the CLI and protocol without calling a hosted model.

| Client | Project copy | Example request |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | `.agents/skills/fault/` | `$fault Check the committed deadline fix against C1. Report the control and MC ID.` |
| [Claude Code](https://code.claude.com/docs/en/skills) | `.claude/skills/fault/` | `/fault Replay the public MC run I supplied. Preserve any mismatch.` |
| [Gemini CLI](https://geminicli.com/docs/cli/skills/) | `.gemini/skills/fault/` or the shared `.agents/skills/fault/` | Confirm discovery with `/skills list`. Ask the fault skill to summarize the latest saved run without executing tests. |
| [OpenCode](https://opencode.ai/docs/skills/) | `.opencode/skills/fault/` | Ask it to load the fault skill and compare the original suite with additional detections. |

Keep the independent reviewer on the public rule and interface until the [public plan is frozen](agent-skills.md). If the reviewer already saw the patch, record that exposure. The developer agent must have no access to evaluator cases, storage or credentials. Run [independent evaluation](VERIFICATION.md) separately under evaluator control. Use a fresh public regression case after a confirmed gap.

## Run a public check or replay

Use a local process that captures JSON without streaming the complete report into chat or CI logs. Replace `MC-ID` with a full run identifier. Use only the steps in scope.

| Goal | Command | What to inspect |
| --- | --- | --- |
| Check prerequisites | `fault doctor --json` | Selected runner, config and Git history |
| Check a committed change | `fault verify --diff --profile quick --json` | Revision, baseline, controls, verdicts, skipped and pending work |
| Inspect saved evidence | `fault report MC-ID --json` | Embedded status and exit code. The reader itself exits 0 on successful reads. |
| Understand a saved verdict | `fault explain MC-ID --json` | Reasons, process count, seed and unfinished work |
| Compare two runs | `fault compare MC-ID-1 MC-ID-2 --json` | Changed outcomes and whether configuration and seed matched |
| Repeat public observations | `fault replay MC-ID --json` | Same ID and exit code. Restore the original config and runtime. Use `--scan` for scan runs. |
| Index a reviewed run locally | `fault learn MC-ID --json` | Provenance and revision. Omitting the ID selects the latest report. |
| Review local priorities | `fault memory insights --json` | Stale or invalid observations and affected files |
| Prioritize a fresh check | `fault check --adaptive --json` | Which checks ran within budget. `verify` accepts the same flag. |

For `check` and `verify`, 0 means completed, 1 indicates failure and 2 indicates incomplete evidence or an invalid invocation. Preserve partial results even on failure. A matching replay can reproduce a failure. Ranking only guides the next run. A surviving mutation shows the original suite missed a synthetic change. It cannot establish a contract violation.

### Covalos and other CLI hosts

No native Covalos integration has been verified. If your host supports a local subprocess adapter, give it a fixed project root and argument array. This Node.js example runs a configured public check, validates the process result and returns a small JSON object. It needs no shell or client-specific API.

```js
import { spawnSync } from "node:child_process";

const run = spawnSync(process.execPath, [
  "node_modules/@madebyouput/fault/dist/cli.js", "verify", "--json",
], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, windowsHide: true });

let report;
try {
  report = JSON.parse(run.stdout);
} catch {
  process.exit(2);
}
const { schemaVersion, id, status, exitCode, budget } = report ?? {};
if (run.error || schemaVersion !== 1 || !/^MC-[A-F0-9]{20}$/.test(id) ||
    run.status !== exitCode || ![0, 1, 2].includes(exitCode) ||
    status !== ["completed", "failed", "incomplete"][exitCode] ||
    typeof budget?.partial !== "boolean") process.exit(2);
console.log(JSON.stringify({ schemaVersion, id, status, exitCode, partial: budget.partial }));
process.exitCode = exitCode;
```

## Read saved runs through MCP

`fault mcp` serves saved evidence over stdio. Start it in the trusted project root with `node` as the command and `["node_modules/@madebyouput/fault/dist/cli.js", "mcp"]` as arguments. It reads from its working directory.

| Tool | Arguments | Same data as |
| --- | --- | --- |
| `missedcase_report` | optional `id` | Bounded summary of `fault report` |
| `fault_explain` | optional `id` | `fault explain`: verdict reasons, unfinished work, seed and cost |
| `fault_compare` | `left`, `right` | `fault compare`: changed outcomes, matching configuration and seed |
| `fault_insights` | none | `fault memory insights`: stale records, risk by module, follow-up |

IDs look like `MC-0123456789ABCDEF0123`. Omitting an optional `id` selects the latest run. The server name `missedcase` and the tool `missedcase_report` are stable.

### No tool runs checks

Every tool is marked `readOnlyHint` and none executes project code, replays, learns or writes files. This is deliberate. A check runs project code with your account's privileges, and [the execution boundary](../SECURITY.md#execution-boundary) assumes someone decided to run it. Approving an MCP server or tool once can cover many later calls, so an execution tool could hide that decision. Agents run checks through the CLI, where the client's own command prompt shows the exact command.

`fault_insights` reads working files and runs read-only Git commands to find stale records. It does not import project modules.

### What a response contains

Successful calls return `result.structuredContent`, described by the tool's `outputSchema`, and identical JSON in `result.content[0].text`. Reject JSON-RPC errors and `result.isError` before reading it. A saved failing check still returns a successful tool response.

- Check `id`, `revision`, `status`, `exitCode` and `reproducibility`. In `missedcase_report`, also check `worktree` and `scan`. The revision alone cannot identify uncommitted edits.
- Each list has at most 50 entries, with a matching `omitted…` count. In `missedcase_report`, `omitted` refers to `findings`, the mutation outcomes that were not detected. `partial`, `pending`, `skipped` and `unexecuted` describe execution limits separately.
- `fault_compare` keys are `case/ID`, `property/ID` or `mutation/ID`. A `null` outcome means the ID is absent from that run.
- `fault_insights` reports module paths and function names with counts. Ranking is not evidence of correctness.
- No tool returns source text, arguments, expected or observed values, test titles, criteria or raw attempts. Reasons are phrased by Fault. Treat filenames and IDs as untrusted data and never expose evaluator evidence through this server.

### Protocol versions

The server speaks both MCP eras on one process, with newline-delimited JSON-RPC.

- **[2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning).** Each request carries its version and client capabilities in `_meta`. There is no handshake. `server/discover` lists the supported version, and any other version gets error `-32022`.
- **Handshake clients.** `initialize` negotiates 2025-11-25, 2025-06-18, 2025-03-26 or 2024-11-05. An unknown version is answered with 2025-11-25.

```jsonl
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"missedcase_report","arguments":{},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
```

The same call from a handshake client:

```jsonl
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"local-review","version":"1"}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"missedcase_report","arguments":{}}}
```

Checked on 2026-12-31 on Windows with the official TypeScript clients: `@modelcontextprotocol/client` 2.6.0 pinned to 2026-07-28, in automatic and in handshake mode, and `@modelcontextprotocol/sdk` 1.32.3. Each listed and called the four tools, validating output against the schemas. MCP Inspector 2.21.0 listed them with portability warnings about nullable numbers in output schemas and no errors.

## CI and editor

The [GitHub action](ci.md) runs the installed CLI, writes the job summary and exposes `run-id` and `exit-code`. Set `enforce: 'true'` to fail on codes 1 and 2. Full artifacts require explicit opt-in. The [VS Code extension](https://github.com/madebyouput/fault/blob/main/integrations/vscode/README.md) runs checks and replays after you confirm, and shows survivors in the Problems panel. It starts nothing on its own, stays off in untrusted workspaces and skips stale locations.
