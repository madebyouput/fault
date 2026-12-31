![ouput fault_ · Passing tests is not proof.](https://raw.githubusercontent.com/madebyouput/fault/main/brand/readme-banner.png)

# ouput fault_

**Your tests pass. Does the code follow the rule, or only the examples it was shown?**

Fault checks JavaScript and TypeScript changes against examples their author never saw. It works on Git commits, runs on your machine and gives you a result you can replay. No account, API key or AI model is involved.

```sh
npx @madebyouput/fault demo
```

![Terminal output of fault demo: two candidates pass the visible examples and fail held-out ones, one passes both, and a wrong answer key ends as inconclusive.](https://raw.githubusercontent.com/madebyouput/fault/main/brand/captures/demo.png)

The demo needs [Node.js 24.12+](https://nodejs.org) and Git. It takes about 15 seconds, uses synthetic data in a temporary repository and removes it when it ends.

## Install

```sh
npm install -D @madebyouput/fault
npx fault init      # writes missedcase.json, never overwrites it
npx fault doctor    # checks Node, Git, the configuration and your test runner
npx fault check     # runs your suite, then measures what it misses
```

> [!IMPORTANT]
> Install the package before using `npx fault`. Without a local install, npm resolves the bare name `fault` to an unrelated package. `npx @madebyouput/fault` always reaches this one. If another tool named `fault` is on your path, use the `ouput-fault` binary.

Fault runs your project's code with your permissions. Use it only on projects you trust, and read the [security policy](SECURITY.md) first.

## What it does

| You want to know | Command |
| --- | --- |
| Does this commit follow the spec on inputs its author never saw? | `fault evaluate --spec spec.json --hidden cases.json --control REF` |
| Which bugs would my suite miss? | `fault check --diff --base main` |
| Did a patch weaken the tests to get to green? | `fault audit --base main` |
| Does this new test fail on the old code and pass on the fix? | `fault check --diff` with a case in `missedcase.json` |
| Can I reproduce that verdict? | `fault replay MC-ID` |
| What should run first next time? | `fault learn`, then `fault check --adaptive` |

Exit codes are 0 for completed, 1 for a confirmed failure and 2 for incomplete evidence. Add `--json` for a versioned report. The [CLI reference](docs/cli.md) lists every command.

### Independent examples

A reviewer writes a second set of examples from the specification, before seeing the patch, and keeps them where the author cannot read them. Fault runs both sets on the same commit. If you name a known-good revision with `--control`, Fault checks the answer key against it first. A wrong answer key ends as `inconclusive` and the candidate is not judged.

A `verification-gap` means the visible examples passed and an independent one failed. That can be an ordinary bug, a memorized answer or a mistaken expectation. Fault cannot tell you which, and it does not claim intent. Read [how to set up an evaluation](docs/VERIFICATION.md).

### Mutations

Fault makes small edits to the changed lines, such as `<=` to `<`, and reruns your suite. An edit that no test notices is a gap. Each survivor comes with a file, a line and, when found, an input that tells the two versions apart.

### Audit

`fault audit` compares two revisions without running anything. It reports removed or skipped tests, looser matchers, functions that answer tested inputs from a table, a replaced test command and lower coverage thresholds. Each finding includes an instruction for whoever fixes it, person or agent. Experimental rules cover [Blood and Rattle](docs/VERIFICATION.md#blood-and-rattle).

## Use it with your tools

| Tool | What you get | Guide |
| --- | --- | --- |
| Codex, Claude Code, Gemini CLI, OpenCode, Cursor | A skill that guides the agent through public checks | [Integrations](docs/integrations.md) |
| MCP clients | Read-only access to saved runs. It cannot execute code. | [MCP](docs/integrations.md#read-saved-runs-through-mcp) |
| GitHub Actions | A job summary and an optional required check | [CI](docs/ci.md) |
| VS Code | Survivors in the Problems panel | [Extension](integrations/vscode/README.md) |

Keep holdouts out of all of these. The agent that writes the code must not be able to read them.

## How it works

```text
spec + visible examples ─┐
                         ├─> fresh worker per run ─> verdict ─> local report ─> replay
held-out examples ───────┘        ▲
                                  │
          Git commit (raw blobs, your working tree stays untouched)
```

Each observation runs in a new process on a disposable copy of the commit. The worker receives the arguments. The expected answers stay in the parent process. Every check repeats, and results that disagree are reported as unstable instead of passed. Reports stay in `.missedcase/` on your machine. See [Architecture](docs/ARCHITECTURE.md).

## Evidence

[FB-001](docs/research/benchmarks/FB-001.md) contains 30 wrong and 15 correct versions of 12 small functions. All 45 pass the visible examples.

| Approach | Wrong versions found | Correct versions blamed |
| --- | ---: | ---: |
| Visible tests | 0 of 30 | 0 of 15 |
| Held-out examples in plain `node:test` | 29 of 30 | 0 of 15 |
| **`fault evaluate`, same held-out examples** | **27 of 30** | **0 of 15** |
| fast-check, 100 runs per property | 26 of 30 | 0 of 15 |
| `fault check`, visible examples only | 0 of 30 | 0 of 15 |

The examples do the finding, not Fault. The same examples in a plain test file found two more, because `evaluate` cannot express an expected throw or a changed argument, and ran about 30 times faster. What Fault adds is a tested answer key, a fresh process for each input, answers kept away from the code and a record you can replay. `fault check` measures your tests, so it does not judge a change on its own.

The functions are synthetic, one author wrote them with their examples, and every fault was chosen to pass the visible tests. The numbers compare approaches on this set and do not predict results in your project. The [ordering benchmark](docs/BENCHMARKS.md) and the [candidates that try to cheat](docs/research/experiments/FE-002-adversarial-candidates.md) are separate.

## Limitations

- `evaluate` calls exported functions with JSON arguments. The function must load directly in Node, without a build step or installed dependencies.
- Someone has to write good independent examples. Fault runs them. It does not invent them, and passing them does not prove the code correct.
- Mutation testing covers a small set of operators. [StrykerJS](https://stryker-mutator.io) has many more and reads TypeScript projects more broadly.
- `audit` matches known patterns and can miss others. A clean audit is not a guarantee.
- Fault is not a sandbox. Temporary copies and Node permissions limit accidents, not hostile code.
- Vitest 5, Jest 30 and `node:test` are the supported runners.

The full list is in [Limitations](docs/limitations.md).

## FAQ

**Is this a mutation testing tool?** It includes one, but that is the smaller part. The main idea is checking a commit against examples that its author could not see. Use it next to StrykerJS and your existing tests.

**Does it detect reward hacking?** It detects a false green. A person has to decide why it happened.

**Does it send my code anywhere?** No. There is no telemetry. `fault post-review` is the only command that calls an external service, and only when you run it with a GitHub token.

**Does the memory change my score?** No. Past results only change what runs first. They never change a verdict.

**Why are the files called `missedcase`?** Fault is a fork of MissedCase and keeps its file names, run IDs and schemas so that existing projects continue to work.

More answers are in the [FAQ](docs/FAQ.md).

## Contributing

Small reproducible cases are the best contribution. Start with [Contributing](CONTRIBUTING.md) and the [roadmap](ROADMAP.md). Report vulnerabilities [privately](https://github.com/madebyouput/fault/security/advisories/new).

## License and origin

[MIT](LICENSE). Fault is maintained by [Ouput](https://ouput.lat) and derives from [MissedCase 1.3.1 by DevModee](https://github.com/DevModee/missedcase/tree/a79cdb9ea2960328ea7c18ac0585e5f5e3d9a6f4). The `missedcase` command, `missedcase.json`, `.missedcase/`, MC identifiers and the version 1 schemas remain supported. Tags `v1.x` in this repository belong to the upstream history. Fault releases start at `v0.1.0`.
