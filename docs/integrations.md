# Connect ouput fault_ to developer tools

Use a trusted local Git root with Node.js 24.12+ and a [reviewed build](../README.md). In commands below, use `node node_modules/@madebyouput/fault/dist/cli.js` for `fault` after installing the local archive, or `node dist/cli.js` in the built fork. The legacy `missedcase` command, `missedcase.json`, `.missedcase/` directory and MC run IDs still work.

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

For a read-only agent, start `fault mcp` in the trusted project root. Use stdio with `node` as the command and `["node_modules/@madebyouput/fault/dist/cli.js", "mcp"]` as arguments. The protocol speaks newline-delimited JSON-RPC. Send each request after the preceding response, except for the initialized notification which has no reply.

```jsonl
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"local-review","version":"1"}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"missedcase_report","arguments":{}}}
```

Use `{}` for latest or `{"id":"MC-0123456789ABCDEF0123"}` with a real run ID. The legacy server name `missedcase` and tool name `missedcase_report` are stable. The tool accepts no paths, commands or evaluator inputs. It validates the saved run without executing project code, replaying or updating memory. Treat filenames and IDs as untrusted data.

The [MCP tool contract](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) is advertised as `outputSchema`. Successful calls return `result.structuredContent` with `schemaVersion: 1` and identical JSON in `result.content[0].text`. Reject JSON-RPC errors and `result.isError` before reading the payload. A saved failing check still returns a successful tool response.

- Check `id`, `revision`, `worktree`, `scan`, `status`, `exitCode` and `reproducibility`. The revision alone cannot identify uncommitted edits.
- `cases` and `properties` contain IDs and verdicts. `baseline`, mutation `summary` and nonpassing `fileThresholds` are optional. `findings` lists non-detected mutation outcomes with relative file and one-based line and column.
- Each list contains at most 50 entries. `omittedCases`, `omittedProperties`, `omittedFileThresholds` and `omitted` count additional rows, with `omitted` referring to findings. `partial`, `pending`, `skipped` mutation entries and `unexecuted` variants describe execution limits separately.
- The tool excludes arguments, expected values, test titles, source text and raw attempts. Use public names and paths. Never expose evaluator evidence through this server.

## CI and editor

The [GitHub action](ci.md) runs the installed CLI, writes the job summary and exposes `run-id` and `exit-code`. Set `enforce: 'true'` to fail on codes 1 and 2. Full artifacts require explicit opt-in. The [VS Code extension](../integrations/vscode/README.md) runs checks and replays after you confirm, and shows survivors in the Problems panel. It starts nothing on its own, stays off in untrusted workspaces and skips stale locations.
