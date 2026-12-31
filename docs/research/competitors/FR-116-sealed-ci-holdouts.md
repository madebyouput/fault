# FR-116 · isumitjha/holdout: sealed tests in the repository

- **Relationship:** complementary. Solves the separation problem Fault leaves to the operator.
- **Version analyzed:** v0.1.0 (README; repository pushed 2026-12-24).
- **Read on:** 2026-12-31. 0 stars, MIT.

## Sources

- [Repository](https://github.com/isumitjha/holdout)
- Background: Simon Willison on [StrongDM's scenario holdouts](https://simonwillison.net/2026/Feb/7/software-factory/) (2026-02-07)

## What it solves

Hidden tests must live somewhere the agent cannot read, yet CI must run them.

## Method

Encrypts a test folder with `age` to a key only CI holds; ciphertext stays in the repository. The Action takes sealed tests from the PR's base commit, runs them in a temporary checkout and reports only counts and opaque failure IDs. `--share` seals a random fraction. Refuses fork code.

## Evidence

README claims. It runs ordinary test files (pytest, Vitest and others), not JSON point cases.

## Limitations

Code under test still executes where the decrypted tests are; the README points to its trust model. Linux and macOS runners only. Files committed before sealing remain in history.

## What Fault can learn

Fault says "keep the cases outside all directories available to the developer agent" and stops there. That is the hardest step and the one users will skip. Also: take the holdout from the **base** commit, and limit feedback to opaque IDs.

## Concrete implementation

1. A documented recipe using `age` plus CI secrets that feeds `fault evaluate --hidden`, with the decrypted file outside the checkout (Fault already enforces this).
2. `fault evaluate --feedback minimal`: verdict and requirement IDs only.
3. A retry counter in the private record, since each pass/fail answer leaks information.

No cryptography of Fault's own.

## How to validate

In a scratch CI repository with synthetic cases: the PR author cannot change which holdout runs; no case value appears in logs, summary or artifacts; a forked PR does not receive the secret. Security review before documenting as a guarantee (see `SECURITY.md`).

## Article-worthiness

**Medium:** a practical how-to, "where do hidden tests live?", crediting this project.
