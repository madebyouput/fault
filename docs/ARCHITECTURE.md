# Architecture of ouput fault_

The [audit](upstream-audit.md) maps the upstream execution path. The [independent evaluator](VERIFICATION.md) reads a reviewer plan and external examples, observes one candidate commit in fresh workers and checks equality in the controller. Public verification retains the original evidence and replay formats.

## How a check works

MissedCase connects an explicit requirement to repeatable observations. The local CLI coordinates Git, Node processes and JSON reports. An agent can propose a test through the [skill](agent-skills.md), but a check needs no model or API key.

## Evidence flow

1. **Select inputs.** The CLI reads the current [configuration](configuration.md). Git supplies the candidate and its first parent or a requested merge base. The engine reads raw blobs with `ls-tree` and `cat-file`. It leaves the working tree, index and checked-out branch in place. Only `--worktree` includes local edits.
2. **Validate the plan.** With `review` enabled, the engine checks the specification, declared visibility, cases, properties and named test and control file digests against the frozen plan. Conflicting explicit expectations for the same export and arguments stop the check.
3. **Compare behavior.** A session writes a disposable copy per launch. It runs the control on each available side before evaluating the case. Direct probes call an export. For [named tests](test-runners.md), the adapter places the candidate test or control file on the corresponding snapshot. Other imported helpers come from that snapshot. Repeats use new processes.
4. **Measure sensitivity.** The configured baseline runs on the candidate. [Properties](properties.md) explore candidate behavior. A stable passing baseline enables [mutation testing](mutation-testing.md). A separate [history strategy](project-dna.md) can reorder variants before the budget cuts off execution.
5. **Keep evidence.** The CLI validates the [report](../schemas/missedcase-report.v1.schema.json), saves it locally, updates eligible regression cards and optionally writes CI summaries. [Replay](replay.md) reconstructs the experiment from trusted local inputs.

## Read a verification case

For a stable expectation checked on both revisions with passing controls, these verdicts summarize the repeated assertions.

| Before | After | Verdict |
| --- | --- | --- |
| Fail | Pass | `verified-fix` |
| Pass | Pass | `passed-both` |
| Pass | Fail | `regression` |
| Fail | Fail | `persistent-failure` |

A failed control, missing module dependency, timeout or ambiguous failure cannot establish a fix. Inconsistent repeated observations can produce `flaky`. A passing assertion on a new module without a compatible base yields `candidate-only`. Two exports compared within one revision can reveal a `difference`. A historical interpretation also requires checking the case's `mode` and the actual revisions.

A requirement can be wrong. A test can express a different rule. Inspect its assertion, control and actual outputs before relying on a verdict. See [limitations](limitations.md).

## Independent review and learning

`design` imports only a reviewed matrix and specification. `evaluate` uses the existing session with fixed limits and no local dependencies, passes arguments to the worker and keeps comparisons in the controller. A private receipt is opt-in and excluded from standard reports, agent APIs and [learning](MEMORY.md). The user controls both the evaluator and the operating-system boundary. Node [permissions](https://nodejs.org/api/permissions.html) restrict ordinary access. They cannot contain a hostile program. Disposable copies and process timeouts do not replace isolation.

[Reward hacking research](https://openai.com/safety-alignment/how-we-detect-frontier-model-misalignment/) describes tests weakened to improve a measured score. Separately owned examples, a reference control and review of test changes address different parts of that risk. A disparity alone cannot establish motive.

The [incremental mutation approach in StrykerJS](https://stryker-mutator.io/docs/stryker-js/incremental/) informed our distinction between reusing observations and changing their order. `--adaptive` prioritizes eligible observations. `--incremental` is a separate opt-in to the upstream cache with environment, tree, baseline and candidate checks. Use fresh checks for release decisions. We evaluated [Node's SQLite interface](https://nodejs.org/api/sqlite.html) against atomic per-run JSON. JSON keeps this first format directly inspectable using existing validation and storage. A large history may justify an indexed backend once profiling shows a need.
