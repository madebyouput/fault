# ouput fault_ benchmarks

These [synthetic fixtures](../benchmarks/fault/corpus.json) test regression detection and mutation ordering separately. [Trial data](https://github.com/madebyouput/fault/blob/main/benchmarks/fault/results.json) include adverse outcomes, Git revisions, build hashes, run IDs, observations, process counts, time and peak RSS. [Earlier MissedCase studies](https://github.com/madebyouput/fault/blob/main/docs/legacy-benchmarks.md) use different workloads and remain separate.

For a comparison of approaches on 45 candidates, including where Fault finds less than a plain test file, read [FB-001](https://github.com/madebyouput/fault/blob/main/docs/research/benchmarks/FB-001.md). The rest of this page covers mutation ordering and an earlier comparison with MissedCase.

## Results

**The extra checks found two defects the original suite missed. Learning changed the order of known mutations but added no detections.** Three independent trials agreed for every arm on every panel. No observation was inconclusive. The fork build was 0.1.0-dev.0 and the upstream release was MissedCase 1.3.1.

| Regression checker | Found | Missed | False positives | Median wall ms | Controller peak KiB | Worker peak KiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original node:test | 1/4 | 3 | 0/2 | 299 | 68,800 | — |
| MissedCase generic | 3/4 | 1 | 0/2 | 5,269 | 130,604 | 67,080 |
| fault_ generic | 3/4 | 1 | 0/2 | 5,841 | 129,848 | 67,224 |
| fault_ adaptive | 3/4 | 1 | 0/2 | 5,344 | 130,248 | 67,208 |

All arms detected the refund error. The revision checkers also caught rounding down and the exclusive waiver threshold. **Every arm missed the missing trim** because none of the public examples included surrounding spaces. Adding one such assertion would address that gap in a future suite. The held-out run stays unchanged.

All three revision checkers ran four mutations on each mutation panel. The original suite killed two arithmetic edits (50%). The age assertion killed one additional edit (75% combined). The day-window boundary survived both. No candidate was skipped or excluded. Mutation results below count only the **first two** edits in each order.

| Inputs | Engine | Suite detections | Additional detections | Survived suite | Median wall ms, full run | Controller peak KiB | Worker peak KiB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Recurrent | MissedCase | 2 | 0 | 0 | 6,157 | 130,868 | 67,916 |
| Recurrent | fault_ generic | 2 | 0 | 0 | 6,484 | 129,840 | 67,364 |
| Recurrent | fault_ adaptive | 0 | 1 | 2 | 6,657 | 130,488 | 67,768 |
| Changed | MissedCase | 2 | 0 | 0 | 28,093 | 130,708 | 67,928 |
| Changed | fault_ generic | 2 | 0 | 0 | 23,422 | 130,348 | 67,884 |
| Changed | fault_ adaptive | 2 | 0 | 0 | 20,026 | 130,784 | 67,948 |

On unchanged inputs, adaptive ordering brought the two known suite gaps to the front. This reduced combined detections in the first two positions from two to one. When the window implementation changed, the suite's dependency fingerprint changed and the old ranking became ineligible. All three orders then matched. This sample supports using adaptive mode to revisit known survivors, with no demonstrated improvement on changed code.

Training took 13,912 ms for six regression observations and 6,656 ms for eight observations on the mutation panel. Each full revision check launched 50 child processes for regressions or 46 for mutations, regardless of ordering. The direct suite used two test runner invocations. Ordering alone saved no launches.

## Reproduce

Use Node 24.12 or newer, Git and a disposable local checkout. The reference run used Node 26.7.0 and Git 2.55.0.windows.3 on Windows x64. The benchmark generates two temporary Git repositories with dependency-free functions. It performs no downloads, model calls or writes to project history. Run only trusted builds.

```sh
npm ci --ignore-scripts --no-fund --no-audit
npm run build
node benchmarks/fault/run.mjs --repeats 3 --output local-results.json
```

With the package installed, `fault benchmark` runs the local comparison. Use `--repeats 1` with the standalone driver for a smoke test. Select a fresh output path each time.

For the published fourth arm, build the original MissedCase release from the parent history of this fork. The reference run used the same installed versions of TypeScript, fast-check and Zod in both builds. The following commands assume a POSIX shell, a full clone containing the upstream commit and a fresh directory under the checkout.

```sh
mkdir -p .scratch/upstream
git archive a79cdb9ea2960328ea7c18ac0585e5f5e3d9a6f4 src package.json tsconfig.json tsconfig.build.json | tar -x -C .scratch/upstream
node node_modules/typescript/bin/tsc -p .scratch/upstream/tsconfig.build.json
node benchmarks/fault/run.mjs --upstream-dist .scratch/upstream/dist --repeats 3 --output comparison.json
```

The driver can also read a frozen fork build via `--dist path/to/dist`. Keep its package manifest one level above `dist` and make the locked dependencies available. The driver hashes the sorted JavaScript files in each build. Rebuilding after a code change can change this hash. Short-lived evidence directories are removed on completion. Repeat the protocol to recreate them.

## What is held out

The corpus was fixed before measuring the strategies. The driver checks its parsed JSON against SHA-256 `f573fbf686a8556417330914ba08bf44d8e06009f215e642efb5ef266c7e79b0`. The labels and later implementations never enter the training run. The same public checks and suite are present throughout, just as in a project with a stable test suite. The split is by Git revision. It does not evaluate discovery of new tests or transfer to unrelated projects.

1. Commit an initial and a training revision. Run a generic check once and learn from its persisted evidence. The training regressions panel contains an earlier rounding error. The mutation panel learns four edits in previously correct code.
2. Commit the evaluation base and then the candidate. For mutations, first create a separate descendant with unchanged module and test bytes to measure repeat ordering. The later candidate edits one module. All evaluation checks use the same base for their panel. No evaluation result is learned.
3. Rotate arm order each round. Launch one fresh controller per engine check, with UTC, seed 42, two observations per assertion and suite, at most 120 child launches, 20 seconds per child and 120 seconds per engine check. Use no installed fixture dependencies, incremental cache or Project DNA. The regression panel disables mutations. The mutation panel runs up to four.
4. Score a case alarm only for a confirmed regression or a failed original assertion. Count incomplete, missing or unstable observations separately. A correct control that raises an alarm is a false positive. The engine table scores individual case verdicts, since the aggregate suite exit cannot identify each defect. The standalone original suite runs twice via Node's test runner and uses its assertion identities.
5. Compare complete trials within each arm by recorded evidence, including run identifiers where available, case order, baseline failures and mutation outcomes. Costs are excluded. For mutation prefixes, inspect the first two results in each full run. These are ordering measurements, with no projection of wall time or early-exit behavior.

## Answer key

The following witnesses distinguish each faulty candidate from its correct base. The driver verifies each candidate against the expected answer after collecting observations. These values serve as labels. Only the configured suite and cases affect scores. In particular, checking equality at 60 also serves as the witness for the waiver rule.

| Requirement | Witness | Expected | Fault |
| --- | --- | --- | --- |
| Deduct the refund from 100 | 12 | 88 | Adds the refund |
| Trim spaces and lower-case the label | `" Go "` | `"go"` | Leaves surrounding spaces |
| Charge per started day | 47 hours | 2 | Rounds down |
| Waive fees from 60 points | 60 | true | Excludes equality |

The controls change `x < 4` to `x <= 3` for whole counts and floor to truncation for nonnegative amounts. We also checked both transformations for integers 0 through 100. Two controls provide little evidence about the population false-positive rate.

## Interpreting costs

Wall measurements include controller startup, module loading, snapshot reads and child launches. They exclude installing tools, compiling code, constructing Git history and exporting the result. The training measurement also includes saving the report and learning. Peak RSS is the operating system's per-process high water mark in KiB, never the sum across children. The direct Node reporter measures its controller only. The checker additionally records peak export worker RSS where available.

The direct suite exercises one revision. Each checker also compares assertions and controls on two revisions, then runs the original suite and any selected mutations. The cost difference includes this extra work. For profiling, run on an idle machine, keep the power profile and runtime fixed, and inspect individual trials for timeouts and outliers. Concurrent load on this machine increased latency during the final panel. These measurements cannot establish a speed ranking.

## Follow-up experiment on returning to a known revision

The ranking experiment did not improve total detection. We kept its results intact and tested a separate optimization. When a later check has displaced the latest report, can an explicit learning record recover verified work from a prior identical snapshot?

Run `node benchmarks/fault/revisit.mjs` after building. This separate [experiment](../benchmarks/fault/revisit.mjs) uses a deliberately weak dependency-free probe on a range predicate. It records one check, learns it, then persists a check at seed 123. Six alternating trials at the original seed use the same commit, accepted configuration, repeated baseline and incremental mode. Three also enable adaptive lookup. None replaces the latest report.

| Mode | Child processes per trial | Mutations reused | Median check duration |
| --- | ---: | ---: | ---: |
| Incremental | 8 | 0 | 1,140 ms |
| Adaptive and incremental | 2 | 3 | 599 ms |

[Recorded observations](https://github.com/madebyouput/fault/blob/main/benchmarks/fault/revisit.json) include the same evidence ID for all six runs. The baseline ran twice each time. The three mutants survived every trial, so the original mutation score remained **0%**. Changing the code gave zero cache hits. The initial check and intervening run cost extra work. These results measure repeated verification of one unchanged fixture on a busy Windows machine. They give no estimate of savings for new code. This follow-up used the later archive lookup implementation. The earlier comparison predates that addition.
