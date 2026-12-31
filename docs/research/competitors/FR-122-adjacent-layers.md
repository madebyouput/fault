# FR-122 · Adjacent verification layers (TestSprite CLI, testreceipt)

- **Relationship:** different layer; both complementary.
- **Version analyzed:** repository state on 2026-12-31.

## Sources

- [TestSprite CLI](https://github.com/TestSprite/testsprite-cli) · [testreceipt](https://github.com/Fanglei-Liu/testreceipt)

## What they solve

- **TestSprite:** does the running app behave for a user?
- **testreceipt:** is the agent's "all tests pass" claim true at that commit?

## Method

- TestSprite drives the live app (browser or API) from a cloud runner; needs a workspace API key.
- testreceipt compares PR descriptions with CI results; ships an Action and a Stop hook.

## Evidence

README claims. testreceipt reports, among agent PRs that claimed passing tests and had a CI result, failing CI tests in 8.7% of 481 (2025) and 0.3% of 644 (June-September 2026). This is one author's study; read its method before citing.

## Limitations

TestSprite is a hosted service, not local. testreceipt checks claims against CI, not whether CI is meaningful.

## What Fault can learn

If blunt false claims have become rare (as that study suggests), the remaining problem is **green CI that does not establish the requirement**. That is Fault's lane. Do not market Fault as catching lying agents.

## Concrete implementation

None in the CLI. In the README, one paragraph "what Fault does not do": no deployed-app testing, no transcript or claim checking, no sandbox.

## How to validate

Ask a reader new to the project to state what Fault does not cover after reading that paragraph.

## Article-worthiness

**Low.** The study is a useful citation.
