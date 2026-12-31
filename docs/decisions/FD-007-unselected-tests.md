# FD-007 · Tests that Fault does not run

**Date:** 2026-12-31. **Status:** accepted.

**Context.** Independent testing of the package put a failing test in `test/cart.js`, a name that `node --test` finds and Fault's default patterns do not. `npm test` failed and `fault check` passed without a word. A later round found the same silence with tests registered through `void test()`, a namespace import or a loop, with a second runner in the project, and with tests in a submodule.

**Decision.** Read the snapshot's script files as syntax. Name every file that looks like a test and does not run.

| What Fault finds | Default `suite.files` | Your own list |
| --- | --- | --- |
| A file that registers tests for this runner, where the runner would look for it | Exit code 2. `fault init` adds its path | Warning |
| A selected file that belongs to another unit test runner | Exit code 2 | Exit code 2 |
| A selected test that a snapshot cannot copy | Exit code 2 | Exit code 2 |
| Browser tests, samples, plain assertion scripts and other possible tests | Warning | Warning |
| Links and submodules | Warning | Warning |

A pattern that starts with `!` in `suite.files` leaves files out and silences the message.

**Alternatives.** Asking each runner for its own list means executing its configuration before the check. Adding `test/**` to the patterns selects helpers without tests, which count as incomplete discovery. Reusing the top-level `exclude` would drop tests in projects that already list their test folder there to keep mutations out.

**Consequences.** Projects configured with an earlier version can see exit code 2 until they add or leave out the listed files. A warning does not change the exit code, so a script that only reads the code should also read `limitations` in the report.
