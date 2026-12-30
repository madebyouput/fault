# Engineering log

## 1 · Upstream audit and stabilization

Base `DevModee/missedcase@a79cdb9` (MIT). On Windows, Node 26.7.0, npm 11.19.0, the unchanged `npm run verify` passed lint, type checking, build and 161 tests in 31 files. Five optional tests were skipped. See the [source review](upstream-audit.md).

The initial independent evaluator prototype passed seven CLI scenarios. The renamed build ran the [coupon demonstration](../examples/fault.mjs) successfully. Its two incorrect implementations passed the visible checks, its reference caught the invalid answer key and its public replay matched. The package uses a development version. No release was published.
A staged build passed lint, 11 evaluator and isolation tests, and the archive install test with both commands. The logo uses the Ouput and Pulse paths with one displaced pixel. See the [brand guide](BRAND.md).

## 2 · Evidence and learning

Added opt-in prioritization and local dispositions on top of regression cards, DNA and the existing incremental cache. A staged build passed six tests covering learning, review history, replay and cache eligibility. [Memory](MEMORY.md) records the scope and invalidation rules.

## 3 - Blind verification and replay

Added matrix-based reviewer generation without source access, private replay, public explanation and comparison, static review signals and stricter suite invalidation. All 18 tests across four focused suites passed, including a changed HEAD and a tampered private record. See [verification](VERIFICATION.md).

## 4 - Integrations, performance and independent QA

Verified the [benchmark](BENCHMARKS.md) summaries against recorded trials and exercised the built CLI with one additional repeat. The node:test controls found one of four defects. Both engines found three. Prioritization brought known survivors forward on an unchanged tree and did not add detections. The follow-up cache experiment reduced launches from eight to two on identical inputs, then reused zero mutants on changed code.

MCP, the action and VS Code passed focused local checks. Independent review identified three ambiguous cases. Generation now checks visible examples across IDs, a stale named detector cannot inherit priority, and dynamic import calls invalidate conservatively. See [integration limits](integrations.md).

## 5 - Development package and handoff

Windows x64, Node 26.7.0, npm 11.19.0. The full `npm run verify` with `MISSEDCASE_VISUAL_TESTS=1` passed lint, type checking, build and 193 tests in 38 files with zero skips. The installed archive exercised both binary names and the demo. The VS Code smoke test passed. A public check on `90c8c0b` against its parent produced `MC-CC977DFBD7C4185AB1E2` locally and replay matched. That check had no applicable changed mutations. Run IDs depend on the environment. Verified the repository-relative links in the documentation.

The package remains a development build. Native client sessions and hostile-code isolation are outside these test results. Read [next steps](../ROADMAP.md) before expanding the claims.

## 6 - Experimental Blood and Rattle audits

Added opt-in static checks using Git snapshots. On Windows x64, Blood 0.0.28 in VM mode with verdict caching disabled passed the default eight cases for the synthetic coupon bug. Two expanded runs and replays failed at seed 18. The corrected control passed all 24 cases. Rattle was assessed statically only. The original separate/a example at 3237c149 produced no findings in its library and BUILD.bazel. In-memory changes to remove a postcondition and disable proofs triggered both expected signals. See the [experiment](articles/blood-rattle.md).

Local verification passed 191 tests with five visual skips. The separate visual run passed all seven tests including those five. Archive installation and the standard demo passed. No runner permissions or verification verdicts changed.

## 7 - Rattle on Linux

The first workflow stopped at the version check with exit 141. Capturing the version before matching it fixed the pipeline. [Run 52818549887](https://github.com/madebyouput/fault/actions/runs/52818549887) passed the Fault audit and all four native controls with the pinned community build of Rattle 3237c149. See [CI](ci.md#rattle-on-linux) for the exact scope and [public precedents](articles/blood-rattle.md#antecedentes-públicos) for related work.
