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

## 8 - Preparing 0.1.0

Work on branch `release/0.1.0`, not published. Windows 11, Node 26.7.0, npm 11.19.0 unless noted.

- **Audit.** Six edits that weaken tests went unnoticed. All six are now reported, with a control commit that stays clean. This is a regression check, not a detection rate. See [FE-001](research/experiments/FE-001-audit-weakening.md).
- **Package tested by a separate role.** An agent that did not write the code worked from the installed archive. It found one blocker: with npm workspaces or `file:` dependencies, `check` loaded the working files instead of the commit and could pass a broken commit. Workspace links now lead to the copied revision, and the new test fails on the previous code. It also found misleading Git errors, `init` running in a subdirectory and Jest's `__tests__` folder being ignored. Those are fixed. The Node 24.12.0 checks passed.
- **Second round.** The same role found that `check` passed while `npm test` failed on a test outside the default patterns. It also found two more ways to test the checkout or an old copy instead of the commit, plus missed and noisy audit signals. Fixed, with tests. See [FD-007](decisions/FD-007-unselected-tests.md), [FE-003](research/experiments/FE-003-workspace-links.md) and [FE-001](research/experiments/FE-001-audit-weakening.md).
- **Third round.** No blocker. Three silent passes remained in narrower cases: unusual ways to register tests, submodules and some pnpm and Yarn layouts. `init` also selected samples and Playwright files. Fixed, with tests in `tests/unit/selection.test.ts` and `tests/e2e/environments.test.ts`.
- **Known gaps left for 0.2.** Monorepos that test each package from its own folder get a warning, not support. Copying large installed packages can use up the time limit. `hook` compares with HEAD, so it misses broken code that an agent already committed. In Vitest, a mutation caught together with a snapshot or by `toThrow` can stay inconclusive.
- **Gaming attempts.** None of eight candidates that try to pass without following the rule got a `passed` verdict. See [FE-002](research/experiments/FE-002-adversarial-candidates.md).
- **Benchmark.** [FB-001](research/benchmarks/FB-001.md) compares six approaches on 45 synthetic versions. Held-out examples found 29 of 30 faults in a plain test file and 27 through `evaluate`. `check` with visible examples only found none and left four correct versions incomplete. Three of those four came from a mutation that made a test throw, which now counts as detected ([FD-006](decisions/FD-006-throwing-mutants.md)). A second run after that fix left one incomplete.
- **Installs.** pnpm and npm's linked strategy failed before and now have coverage in the package test.
- **Distribution.** One [page per channel](distribution/README.md), with sources and the steps that need a person. [Release process](releases/PROCESS.md).
- **Research.** [Index](research/INDEX.md) of papers, alternatives, experiments and rejected ideas.
- **MCP and agents.** The server speaks 2026-07-28 and negotiates older versions. Codex, Claude Code, Gemini CLI and OpenCode connected on Windows without model calls. Cursor was not installed. No tool runs checks.
- **VS Code.** The extension runs checks after confirmation. Tested in VS Code 1.151.1 on Windows. Dialogs were not reviewed by a person.

The new code has not run on Linux or macOS. That needs the branch on GitHub, which waits for approval.
