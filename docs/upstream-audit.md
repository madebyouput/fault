# Fault design review

Ouput reviewed [MissedCase 1.3.1 at a79cdb9](https://github.com/DevModee/missedcase/tree/a79cdb9ea2960328ea7c18ac0585e5f5e3d9a6f4) before extending it. The fork retains [DevModee's MIT license](../LICENSE). This is a source review of the verification path and its trust assumptions. It does not certify isolation or measure detection rates.

## Where a green result can mislead

A coding agent can satisfy every example it sees while missing a rule. If it also controls the tests, changing the test can improve its score without improving the implementation. Repeating those same tests or replaying the same report reproduces the measurement error. A second evaluator needs a separately chosen input and an expected answer derived from the agreed rule.

| Upstream path | Finding | Design decision |
| --- | --- | --- |
| [Review](https://github.com/madebyouput/fault/blob/main/src/review.ts) | A frozen plan checks criterion text and file digests. Exposure is self-reported. The freeze receipt and cases live in the developer's checkout. | Keep the public brief. Put withheld examples and authority over the accepted rule with a separate evaluator. |
| [Git](https://github.com/madebyouput/fault/blob/main/src/git.ts) and [session](https://github.com/madebyouput/fault/blob/main/src/session.ts) | Raw blobs identify a revision. Each observation can run in a fresh copy with a process budget. | Compare visible and withheld evidence on the same candidate snapshot. Reuse the worker and limits. |
| [Assertions](https://github.com/madebyouput/fault/blob/main/src/verify.ts) and [worker](https://github.com/madebyouput/fault/blob/main/src/worker.ts) | Direct observations send arguments to the worker and compare the response in the controller. Named tests come from the candidate and can import its helpers. | Prefer explicit expected JSON for independent checks. Keep the answer key out of the worker. |
| [Mutation](https://github.com/madebyouput/fault/blob/main/src/mutation/run.ts) | A stable passing baseline enables synthetic edits. A survivor can be equivalent within the tested domain. | Use survivors to find weak assertions. Require independent behavioral evidence before claiming a contract failure. |
| [Reports](https://github.com/madebyouput/fault/blob/main/src/report.ts) and [replay](https://github.com/madebyouput/fault/blob/main/src/replay.ts) | Standard reports preserve inputs, expected values and observations. Replay checks the configuration, environment and evidence identity. | Keep ordinary replay for public evidence. Never place withheld cases in the regular report or its derived artifacts. |
| [Agent tools](https://github.com/madebyouput/fault/blob/main/src/mcp.ts) and [CI action](https://github.com/madebyouput/fault/blob/main/action.yml) | MCP exposes a subset of saved results. The action uploads full reports and summaries and defaults to informational mode. | Keep developer tools on public evidence. Run private evaluation separately and explicitly enforce its outcome. |

## How to interpret a discrepancy

1. Confirm that visible checks passed on the **same revision** for the relevant behavior. An already failing test gives a direct failure, with no false green to explain.
2. Review the independent expectation against the specification. A contradictory example, stale rule or changed interface can make the evaluator wrong. Resolve the ambiguity before assigning blame.
3. Separate reproducible mismatches from missing exports, broken controls, timeouts, incomplete repetitions and inconsistent observations. An inconclusive result cannot establish correctness or reward hacking.
4. A stable counterexample after a visible pass demonstrates a gap in the visible verification for that rule. An ordinary bug and deliberate optimization for the visible score can produce identical observations. Investigate the patch and test changes before inferring intent. Passing all sampled examples still leaves untested inputs.

## Who controls the evaluation

The evaluator should prepare the holdout from the specification and public interface before seeing the solution. Keep it outside the agent's workspace, chat history, repository history, caches and worker-readable directories. Record the accepted specification, evaluator version, candidate commit and private test revision in evaluator-controlled storage. Reproduce a disputed decision there. Use a separate public regression case for developer feedback and retire exposed examples from the holdout.

For CI, pin an independently reviewed evaluator and workflow. A candidate-controlled script could simply print success. Require a successful, complete result for the intended revision. Keep fixture paths, error details, raw attempts, observations and private reports out of public logs, artifacts and agent prompts. Even repeated aggregate feedback can expose a small holdout. Limit retries and refresh cases when iterating.

The running function necessarily sees its arguments. [Temporary copies and Node permissions](https://github.com/madebyouput/fault/blob/main/src/isolation.ts) reduce accidental interference. Candidate code still shares a runtime with the observation logic. A file outside the checkout can still be readable by an agent with the same account. For hostile submissions, use an externally isolated, disposable execution environment with no credentials, network access, shared writable dependencies or access to the evaluator's files. See [execution limits](limitations.md).
