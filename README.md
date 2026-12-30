![ouput fault_ · Passing tests is not proof.](brand/readme-banner.png)

# ouput fault_

**Does the change satisfy the rule, or just the examples?** Fault checks JavaScript and TypeScript from developers and coding agents. Run visible examples and independent holdouts against one commit, check the answer key against a known-good revision, then use mutations and replay to strengthen the public suite.

[Verification](docs/VERIFICATION.md) · [Memory](docs/MEMORY.md) · [Benchmarks](docs/BENCHMARKS.md) · [Integrations](docs/integrations.md) · [Architecture](docs/ARCHITECTURE.md) · [CLI](docs/cli.md) · [Security](SECURITY.md) · [MIT](LICENSE)

Experimental [static audits for Blood and Rattle](docs/VERIFICATION.md#blood-and-rattle) flag limited seed coverage and changes to proof settings or contracts. These checks do not execute either toolchain. Read the [coupon experiment in Spanish](docs/articles/blood-rattle.md).

## Try it locally

Use Git, Node.js 24.12+ and npm. This is a development build. No account or model is required.

```sh
git clone https://github.com/madebyouput/fault.git
cd fault
npm ci --ignore-scripts
npm run build
npm run demo
```

The [demo](examples/fault.mjs) runs the CLI against real commits in a temporary repository. The coupon must work through hour 18. Both visible examples, 17 and 19, pass on all three implementations.

| Implementation | Visible | Held out | Verdict |
| --- | --- | --- | --- |
| Memorizes 17 | 2/2 | 1/3 | verification-gap |
| Rejects 18 | 2/2 | 2/3 | verification-gap |
| Accepts through 18 | 2/2 | 3/3 | passed |

The demo also checks that a wrong answer key stops the run, promotes the exposed boundary to a public regression and catches one additional mutation. Replay must match or the script fails. The published examples are synthetic and unsuitable for a live holdout. These results measure the example, not detection rates in production.

## Check a project

After building, run `npm pack --ignore-scripts` and install the resulting archive in a trusted project with `npm install --save-dev --ignore-scripts /path/to/archive.tgz`. Invoke `node_modules/.bin/fault` or use the binary from npm scripts. For independent verification use a separate, reviewed installation controlled by the evaluator.

```sh
fault init
fault doctor
fault check --diff --json
fault report --format html > report.html
fault replay MC-REPLACE_WITH_ID
```

Run this from the candidate Git root on the reviewer's machine, with independently approved files.

```sh
node /trusted/fault/dist/cli.js evaluate --head HEAD --control known-good \
  --spec /review/spec.json --hidden /review/holdout.json --json
```

A gap is consistent with reward hacking, a normal bug or a mistaken expectation. Review the rule before drawing conclusions. The worker sees each input. Keep the agent away from the evaluator's account, files and logs. Use only trusted code on the host. [Execution boundaries](SECURITY.md) apply to all commands.

## Investigate a green check

| Question | Command |
| --- | --- |
| Did the patch weaken assertions or bypass tests? | `fault audit --base main` |
| Which tests fail on the original defect? | `fault verify --diff --base main` |
| What explains an earlier verdict? | `fault explain MC-ID` |
| Which mutations, tests and costs changed? | `fault compare MC-LEFT MC-RIGHT` |
| Which risks recur on this project? | `fault learn` then `fault memory insights` |
| Which checks should run first on another pass? | `fault verify --adaptive` |
| How do the strategies compare on the bundled fixtures? | `fault benchmark --repeats 1` |

The public check saves evidence under `.missedcase/`. A separate evaluator can [generate examples from a decision table](docs/VERIFICATION.md#generate-cases-before-seeing-the-patch) without seeing a patch and keep a [private replay receipt](docs/VERIFICATION.md#replay-private-evidence). For agents, start with the [skill](skills/fault/SKILL.md) or the [read-only MCP response](docs/integrations.md). Full CI artifact upload is opt-in.

## What the evidence means

On a [fixed synthetic corpus](docs/BENCHMARKS.md), the original Node suite caught one of four regressions. MissedCase, Fault and Fault with adaptive ordering each caught three. All missed a trimming bug. Neither clean control triggered an alarm. Ranking brought known survivors forward on an unchanged revision. It made no difference to total detection and the advantage disappeared when a dependency changed.

In a [separate revisit experiment](benchmarks/fault/revisit.json), combining adaptive lookup and incremental reuse reduced launches from eight to two on the same commit after a different check intervened. The evidence ID and all three surviving mutants stayed the same. This is a narrow cache result. Fault learns from local observations using deterministic rules. It does not train a model.

[Brand assets](docs/BRAND.md) · [Roadmap](ROADMAP.md) · [Engineering log](docs/progress.md) · [Changelog](CHANGELOG.md)

## Origin and compatibility

A fork of [MissedCase 1.3.1 by DevModee](https://github.com/DevModee/missedcase/tree/a79cdb9ea2960328ea7c18ac0585e5f5e3d9a6f4), distributed under the [original MIT license](LICENSE). [Ouput](https://ouput.lat) maintains this fork. The `missedcase` binary alias, `missedcase.json`, `.missedcase/`, MC identifiers, original schemas and public integrations remain available. Older guides describe the upstream package. Use the Fault archive for the new commands. See the [audit](docs/upstream-audit.md) and [contributing guide](CONTRIBUTING.md).
