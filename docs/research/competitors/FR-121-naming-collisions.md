# FR-121 · Naming collisions for "fault" / "ouput fault"

- **Relationship:** not a capability competitor. Installation, search and confusion risk.
- **Read on:** 2026-12-31. Registry lookups only; **no trademark search was done**. A missing record does not reserve a name.

## Findings

| Where | What was found | Risk |
| --- | --- | --- |
| npm `fault` | [wooorm/fault](https://github.com/wooorm/fault) 2.0.1 (2021-11-07), "Functional errors with formatted output", **no `bin`**. 19,590,313 downloads for 2026-12-23..29 | High confusion, low execution risk today |
| npm `@madebyouput/fault` | 404: not published | Docs or posts saying it is on npm would be false |
| npm `missedcase` | 1.3.0, upstream, has a `missedcase` bin | `npx missedcase` fetches upstream, not Fault |
| crates.io [`fault-cli`](https://crates.io/crates/fault-cli) | 1.2.1 (2026-10-08), "Network-level fault injection CLI", **installs a binary named `fault`** | **High** |
| [fault-project/fault](https://github.com/fault-project/fault) | Rust CLI `fault`; ships a coding-agent skill installed with `fault skill install --target codex\|claude\|opencode`; 2 stars | **High**: same command, developer tool, agent-facing |
| [fault-project/fault-cli](https://github.com/fault-project/fault-cli), [rebound-how/rebound](https://github.com/rebound-how/rebound) | Earlier generation of the same `fault` tool (archived repo, 12 stars), advertised as fault injection plus an MCP server for agents | Medium |
| PyPI [`fault`](https://pypi.org/project/fault/) | 4.0.1, hardware testing (leonardt/fault) | Low |
| crates.io `fault` | 0.1.0 error-handling library, no binary | Low |
| [Southclaws/fault](https://github.com/Southclaws/fault) | Go error library, 307 stars | Low, search noise |
| npm `fault-cli`, `faultline`, `@thourum/fault`, `@stackline/fault` | Unrelated packages | Low |
| GitHub Marketplace (search "fault") | No action listed as exactly "fault" or "ouput fault" in the returned page; nearby: `faultgate`, `faultline-action`, `agent-fault-check`. Slugs `fault`, `ouput-fault`, `ouput-fault_` returned 404 | Low-medium |
| VS Code Marketplace (first 30 of 44 results for "fault") | No extension named exactly "Fault"; nearby: FaultLine, IBM Fault Analyzer for z/OS. No `madebyouput` result | Low |
| Homebrew core | `fault` formula: 404 | — |

## `npx fault` behavior (probed locally, npm 11.19.0)

- A project containing only a `fault` package without `bin` (simulating the transitive dependency): `npx --offline --no fault doctor` → `could not determine executable to run`.
- Without it installed, offline: `ENOTCACHED` while requesting `registry.npmjs.org/fault`, so **npm resolves the bare name to wooorm's package**. Online, it would offer to download it and then fail, since it has no `bin` (inferred, not executed).
- A future `fault` release with a `bin` would change this to running third-party code. `npm i -D fault` installs the wrong package silently today.

## What Fault can learn

`docs/comparison.md` records that Blindcheck was renamed for exactly this reason. The same test fails for `fault`.

## Concrete implementation

1. In every doc, skill and hook use `npx --no @madebyouput/fault` or `node node_modules/@madebyouput/fault/dist/cli.js`. The skill already says to avoid downloading by name; audit README and VERIFICATION examples that show bare `fault`.
2. Decide before first publish: keep brand "ouput fault_" but add an unambiguous binary (for example `ouput-fault`), with `fault` as a convenience alias; or rename. Keep `missedcase` alias either way.
3. `fault --version` should print `ouput fault_` so users can tell which `fault` ran.
4. Do not install a global `fault` in instructions.

## How to validate

Fresh container: run every documented install and invocation command with the other `fault` on `PATH`; each must reach Fault or fail with a clear message. Repeat the registry checks on release day.

## Article-worthiness

**None.** Fix before publishing.
