![ouput fault_ · Passing tests is not proof.](brand/readme-banner.png)

# ouput fault_

**Does the change satisfy the rule, or just the examples?** Fault checks JavaScript and TypeScript from developers and coding agents. Run visible examples and independent holdouts against one commit, check the answer key against a known-good revision, then use mutations and replay to strengthen the public suite.

[Verification](docs/VERIFICATION.md) · [Architecture](docs/ARCHITECTURE.md) · [CLI](docs/cli.md) · [Security](SECURITY.md) · [MIT](LICENSE)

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

## Origin and compatibility

A fork of [MissedCase 1.3.1 by DevModee](https://github.com/DevModee/missedcase/tree/a79cdb9ea2960328ea7c18ac0585e5f5e3d9a6f4), distributed under the [original MIT license](LICENSE). [Ouput](https://ouput.lat) maintains this fork. The `missedcase` binary alias, `missedcase.json`, `.missedcase/`, MC identifiers, original schemas and public integrations remain available. Older guides describe the upstream package. Use the Fault archive for the new commands. See the [audit](docs/upstream-audit.md) and [contributing guide](CONTRIBUTING.md).
