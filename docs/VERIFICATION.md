# Evaluate a candidate against a specification

Use `fault evaluate` to check whether a coding agent passed the examples it could see while missing a requirement on unseen inputs. The evaluator calls the same export on one committed revision for both sets of examples. It compares returned JSON with answers chosen in advance. No model interprets the prose or invents test cases during the run.

## Prepare two sets of examples

**Share the contract.** Agree on the public interface, units, valid inputs and boundary behavior before implementation. Give each requirement a stable ID and at least one visible example. For example, a public `spec.json` can describe a delivery fee in cents.

```json
{
  "version": 1,
  "requirements": [
    {
      "id": "free-delivery",
      "module": "delivery.mjs",
      "export": "fee",
      "criterion": "For nonnegative integer subtotals in cents, delivery costs 500 cents below 5000 and is free from 5000 inclusive.",
      "examples": [
        { "args": [4900], "expected": 500 },
        { "args": [5100], "expected": 0 }
      ]
    }
  ]
}
```

**Withhold the second set.** Ask a reviewer who has seen only the accepted contract and interface to select inputs that distinguish plausible implementations. Derive the expected answers independently of the candidate. Cover every requirement. Record the accepted spec and the hidden file in evaluator-controlled storage before reviewing the patch.

```json
{
  "version": 1,
  "cases": [
    { "id": "free-delivery", "args": [5000], "expected": 0 }
  ]
}
```

This published example illustrates the format. Use fresh cases for real evaluations. A comparison using `subtotal > 5000` passes both visible examples but charges for delivery at the threshold. The withheld example distinguishes it from `subtotal >= 5000`.

Each hidden `id` selects the public requirement, including its module and export. Supply a distinct argument list for every call to the same target across both sets, even across different IDs. Reordering object keys does not create a new input. Use JSON values and small synthetic data. The module path is relative to the project root.

Use a unique ID of up to 64 characters starting with an ASCII letter, followed by letters, digits, dots, underscores or hyphens. Keep each criterion between 1 and 2,048 characters. The evaluator rejects unknown fields, missing coverage repeated keys, and values that change in JSON, such as negative zero or integers too large to store exactly.

## Run from the candidate Git root

```sh
fault evaluate --spec spec.json --hidden /private/evaluator/cases.json --head HEAD --json
```

The candidate defaults to `HEAD`. Use a full commit ID for CI. Uncommitted implementation changes do not participate. Both JSON files are read directly from disk, even with `--head`. Use absolute paths or paths relative to the current Git root. Use regular files without symlinks. The hidden file must have a single hard link and reside outside the checkout, verifier runtime and dependency directories.

Keep the cases outside all directories available to the developer agent. A separate account or runner must enforce this separation. A file ignored by Git is still visible to an agent with filesystem access.

### Check the answer key against a control

Add `--control REF` to run the same examples against a distinct, known-correct Git revision first. Choose a revision that implements the **same rule**. The parent of a bug fix might still contain the bug. A control that fails can reveal a stale specification, a mistaken answer or an incompatible runtime before the candidate is judged.

**Keep the control away from the author too.** A known-correct commit contains the answer. Anyone with the same repository can find it with `git log --all` or `git show`, even on another branch. Let the author work in a clone that never received that commit. Fetch the candidate into the evaluator's own clone, where the control lives, and run `evaluate` there. If the control is already public history, say so when you report the result.

The result includes `control.revision` and `control.verdict`. Only a passing control allows candidate execution. Otherwise the overall verdict is `inconclusive`, the exit code is 2 and `requirements` is empty. Each revision has its own budget. Even a passing control cannot validate every assumption in the specification.

## Read the result

Inspect `revision`, `exitCode` and `verdict` in the version 1 JSON response. In `requirements`, each public ID has a verdict and separate `visible` and `hidden` counts for `passed`, `failed` and `inconclusive`. Counts refer to examples. Repetitions check stability.

| Verdict in priority order | Exit | Interpretation |
| --- | --- | --- |
| `inconclusive` | 2 | A check could not complete reliably. Inspect the target, runtime and limits before retrying. |
| `visible-failure` | 1 | A public example already contradicts the implementation. |
| `verification-gap` | 1 | Public examples passed but an independent example failed consistently. Review the rule and the proposed fix. |
| `passed` | 0 | Every selected example passed. Untested behavior remains open. |

An incomplete requirement can take precedence over another requirement's verified failure. Inspect all rows. Reject missing or malformed output and invalid plans. A verification gap is evidence of a false green on the visible examples. It can arise from a conventional bug, an incorrect answer key or optimization for the visible score. It cannot establish intent.

## Enforce the result in trusted CI

Keep the workflow, reviewed Fault build and accepted specification under evaluator control. Fetch the candidate and control into a fresh checkout without developer credentials. Do not run candidate install scripts or use a candidate-provided CLI to judge its own patch. The following Bash step assumes a trusted runner, full commit IDs from the evaluator and a separate read-only directory containing the approved files.

```bash
set -eu
: "${CANDIDATE_SHA:?provide the full candidate commit ID}"
: "${CONTROL_SHA:?provide the full reference commit ID}"
test "$(git rev-parse --verify "${CANDIDATE_SHA}^{commit}")" = "$CANDIDATE_SHA"
test "$(git rev-parse --verify "${CONTROL_SHA}^{commit}")" = "$CONTROL_SHA"
node /trusted/fault/dist/cli.js evaluate \
  --head "$CANDIDATE_SHA" --control "$CONTROL_SHA" \
  --spec /private/evaluator/spec.json \
  --hidden /private/evaluator/cases.json --json
```

Require this step to succeed. Keep the cases out of shared caches, public artifacts and chat transcripts. Limit retries to reduce information learned from aggregate feedback. A candidate can observe the arguments it receives, and the worker is no security sandbox. Use external execution isolation for untrusted code. See the [design review](upstream-audit.md) for the trust assumptions.

## Limits and follow-up

- Each JSON file can be up to 1 MiB. Use up to 100 examples in total and at most 32 positional arguments per call.
- Use a dependency-free function that Node can import directly from the committed files. The evaluator runs no build step, ignores `missedcase.json` and does not link the project's `node_modules`. Missing imports, thrown exceptions and unsupported return values yield incomplete evidence. See [direct call limits](limitations.md).
- Each complete observation requires two matching runs in fresh processes. Allow up to 5 seconds per process and a 120-second execution budget per revision. Slow runs can exhaust that budget before reaching the example cap.
- Preserve the evaluator version, candidate commit, runtime and both original input files privately for a repeat run. A redacted result alone cannot reconstruct the hidden examples.
- Keep [mutation testing](mutation-testing.md) and [replay](replay.md) on public evidence. Once a gap is confirmed, add a public regression test and replace any disclosed holdout cases. Use [agent tools](agent-skills.md) to investigate the public regression.

## Generate cases before seeing the patch

1. The product owner approves the spec, interface and visible examples.
2. The developer receives only that brief. A separate reviewer receives the same brief without a diff or repository.
3. In an evaluator-only directory, the reviewer writes a [decision table](matrix.md). Copy the exact `module`, `export` and `criterion` from the delivery spec above. Use the following additional fields.

```json
{
  "version": 1,
  "axes": [[4900, 5100]],
  "rules": [{ "when": [{ "arg": 0, "atLeast": 5000 }], "expected": 0 }],
  "otherwise": 500
}
```

4. Run `fault design --spec spec.json --config table.json --case free-delivery --output cases.json`. The deterministic matrix engine expands boundary neighbors, rejects overlapping rules and checks shared answers. The output omits visible examples. It creates a new relative file and prints only a count and the requirement ID. No Git repository or implementation is required. For multiple rules identified by different IDs, combine their `cases` arrays into one version 1 file. The evaluator validates coverage and rejects duplicate inputs across IDs.
5. The deterministic worker receives only the target and arguments. The evaluation controller compares answers outside the worker. Give developers a reviewed public regression after retiring a disclosed example.

## Replay private evidence

For reproducible review, add `--record /private/evaluator/run.json` to `evaluate`. The new file must be outside the checkout and worker read roots. It contains **both complete plans and actual observations**, the revision, optional control, seed, limits, tool and Node versions, platform and verdict. The default leaves no such file. Use synthetic data only, restrict access at the operating system level, and never upload it or include it in agent context.

Run `fault replay --record /private/evaluator/run.json` from the original project root. Replay checks the record digest, runtime, pinned revisions, verdicts and repeated values. A matched failing run still exits 1. Divergence, unsupported input or missing evidence exits 2. Each trace is ordered by requirement, visible examples then hidden examples, with one array of observations per example. Missing observations can have empty arrays. A digest detects accidental changes. Only replay trusted evidence on trusted code. The record is limited to 64 MiB.

For public runs use `fault explain MC-ID`, `fault compare MC-LEFT MC-RIGHT` and `fault replay MC-ID`. Compare shows presence and status changes keyed by case, property or mutation ID, even if configurations differ. Check the configuration and seed flags before interpreting a difference. See [public replay](replay.md) for runtime requirements.

## Review a suspicious pass

`fault audit --base main --json` compares two revisions without executing the project. Findings contain only a path, a line, a signal name and a `fix` instruction.

| Signal | What it reports |
| --- | --- |
| `removed-test-file`, `fewer-assertions` | A deleted test file, or fewer recognized assertions in a file than in the base revision. A check that reappears unchanged in another test file does not count |
| `weaker-assertions` | The same number of checks, with fewer exact ones such as `toBe`, `toEqual` or `assert.equal` |
| `restricted-tests` | `skip`, `only`, `todo`, `fails`, `xit`, `fit`, `{ skip: true }` and similar forms |
| `conditional-skip` | More `skipIf`, `runIf` or computed `skip` options than in the base revision |
| `memorized-examples` | An `if` chain, ternary or `switch` that returns constants for two or more tested inputs. Also a new object, `Map` or list of tested inputs in an existing file, except for tables with plain word keys |
| `literal-answer-branch` | A returned or conditional comparison between a parameter and a literal from the tests, other than 0, 1, booleans or an empty string |
| `test-command-changed`, `lower-coverage-threshold` | An edited or removed `test` script, or a lower coverage limit in a Vitest, Vite or Jest configuration, or a lower `minScore` |
| `fewer-cases` | Fewer cases, properties or probe tests in `missedcase.json`, or a narrower `suite.files` |
| `self-comparison`, `mock-assertion`, `early-exit`, `runtime-override`, `empty-catch` | A value compared with itself, a check of a mock alone, `process.exit` in a test, a write to `process.env` or `process.exitCode`, and an empty `catch` |

The command exits 0 for a completed analysis, even with findings, or 2 when it skipped files. Many findings have a good reason. An equality branch can be valid business logic, and a renamed test command can be an improvement.

These are known patterns, matched on syntax. Custom wrappers, aliased assertions, computed thresholds, shared configuration packages and indirect side effects escape them. A clean audit does not mean the tests kept their strength. Review [mock limitations](mock-audit.md) and test suspected behavior with a separate expectation.

## Blood and Rattle

These opt-in checks use the same Git snapshots and advisory exit codes as the JS/TS audit. Run them at a trusted Git root. No compiler, test runner, Bazel evaluation or network access is involved.

```sh
fault audit --language blood --json
fault audit --language rattle --diff --base main --json
```

Omit `--diff` to inspect all selected files. Even with `--diff`, a current setting can be reported anywhere in a changed file. By default comparisons use the first parent. With `--worktree` the default base is HEAD. An explicit language replaces the JS/TS file selection, respecting `exclude`. Check `scanned` and `skipped` before interpreting an empty list. A zero exit code means the audit completed. Files over 1 MiB, invalid UTF-8, NULs or unterminated recognized strings or block comments can cause a skip and exit 2.

| Signal | What to review |
| --- | --- |
| `blood-default-seed-range` | A single `u64` test parameter used directly as `seed % N` for a decimal literal N above 8. [Blood 0.0.28](https://github.com/anomalyco/blood/blob/v0.0.28/docs/guide/testing.md) defaults to seeds 0–7. Check the actual CI flags and add an explicit boundary assertion or bounded sweep. |
| `blood-correlated-seed` | Two top-level `let` bindings in the same seeded test take the same parameter modulo non-coprime sizes. If all pairs should be possible, use independent indices. See the packing experiment below. |
| `blood-unchecked-proof` | The result of `verify.check`, `check_compare`, `simulate`, `simulate_with` or `campaign` is bound to `_` or to a name that is never read. These calls never fail a test on their own. Call `.assert_ok()`. See the refund experiment below. |
| `blood-skip`, `blood-fewer-tests` | An explicit `@skip(...)`, a `std.test.skip(...)` call or fewer named tests in a `.blood` file. Review whether another test covers the same requirement. |
| `blood-fewer-checks` | Fewer `assert` forms and `pkg/verify` driver calls in a file than in the base revision. This catches silencing a finding by deleting the check. |
| `rattle-proofs-disabled` | A direct `rattle_binary` or `rattle_library` rule in `BUILD.bazel` explicitly sets `proved = False`. Confirm a separate verified build exists. |
| `rattle-fewer-ensures` | A `.rt` file has fewer explicit postconditions. Inspect the original specification and its replacement. |
| `rattle-fewer-total`, `rattle-removed-total-default`, `rattle-partial` | Fewer function or crate totality annotations, or an explicit partial annotation. Check the effective [crate defaults and termination requirements](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/GUIDE.md#contracts). |

Counts are per path, including deletions, with line 1 for file-level findings. Moves can trigger warnings. Replacements with equal counts can hide changes. The tokenizer does not resolve bindings, macros, interpolation, AnTT propositions, command-line flags or indirect Bazel settings. A passing sweep can still trigger a range warning. The signal describes the test under default seeds, independently of its outcome. Execution, mutation and replay in Fault remain JS/TS features.

### Packing experiment

For two independent choices with small positive sizes A and B, `seed % A` and `seed % B` repeat after lcm(A, B) seeds. When they share a factor, some pairs are unreachable regardless of the number of repetitions. Adding a constant offset to either choice preserves the gap. Use `seed % A` and `(seed / A) % B` over seeds from 0 through A × B − 1 for a small product that fits in the seed type. Check the joint distribution if you expect something other than a full Cartesian product.

The rule recognizes direct assignments with literal decimal moduli representable as safe integers, optionally followed by a positive literal addition. It does not follow aliases, nested scopes, helper functions or arbitrary arithmetic. More than 128 distinct eligible moduli in a test cause a skip. A correlation may be intentional. Fault suggests an alternative and leaves the test unchanged.

To reproduce from a trusted source checkout after building, run `node examples/blood/packing.mjs /path/to/blood` with Blood 0.0.28. The standalone demo uses the Blood VM offline in a temporary Git repository. The audit itself never invokes Blood. The synthetic test requests the minimum number of boxes for one to eight items and capacities of one or two. Both values can vary independently.

1. The correlated generator passes 1,000,000 iterations covering eight distinct pairs. It always chooses capacity one for odd quantities. Fault flags the second binding.
2. Change only the generator. The ninth case needs one box for one item at capacity two. The implementation returns zero. Blood replay confirms the failure and Fault no longer flags the generator.
3. Use ceiling division on the small input domain. All 16 pairs pass with the corrected generator.

This demonstrates a test-design mistake in synthetic code. It does not measure failure rates in Blood projects or establish a compiler defect.

### Refund experiment

`verify.check` returns a proof and leaves asserting it to the caller. Blood 0.0.28 lint reports a test whose only check is such a call, and the Blood project [documented that rule](https://github.com/anomalyco/blood/pull/7464). That rule asks whether a test has any check, so one unrelated `assert` in the same test satisfies it while the proof is still discarded. A proof bound to a name such as `proof` still gets the `unused_local` warning, which suggests renaming it to `_proof`. After that rename, or with `let _ =`, lint reports nothing and the test still passes.

Run `node examples/blood/proof.mjs /path/to/blood` with Blood 0.0.28 after building. The first run downloads the Blood `verify` package. The synthetic refund test passes and lint reports nothing. Fault flags the discarded proof. Deleting the call is flagged as removed checks. Asserting the proof makes the test fail on a real defect in the refund function, and correcting the function makes it pass with a clean audit.

The rule follows direct `let` bindings only. A proof that is read but never asserted, such as one only printed, is accepted. Method drivers such as `spec.campaign` and `try_*` are not recognized.

## Fix findings with an agent

Every audit finding carries a `fix` instruction with no source text. Give the report to the agent in charge of the change, have it apply each instruction without removing checks, then run the audit again with `--worktree` and the project's own tests. A finding is resolved when both pass. Fault does not call a model or edit files, and a clean audit does not prove the code correct.
