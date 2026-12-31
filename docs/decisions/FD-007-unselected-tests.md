# FD-007 · Tests that Fault does not run

**Date:** 2026-12-31. **Status:** accepted.

**Context.** Independent testing of the package put a failing test in `test/cart.js`, a name that `node --test` finds and Fault's default patterns do not. `npm test` failed and `fault check` passed without a word. The same happened with tracked tests in folders that snapshots skip, such as `credentials/`, and with tests committed as symbolic links.

**Decision.** Read the snapshot's script files as syntax and find those that register tests for the configured runner at their top level.

- `fault init` adds their exact paths to `suite.files`.
- A check that uses the default patterns and leaves one out is incomplete, with exit code 2.
- A hand-written `suite.files` can be a deliberate subset, so an unselected test there is a warning.
- A selected test that a snapshot cannot copy makes the check incomplete.
- `exclude` silences all of these.

**Alternatives.** Asking each runner for its own list means executing its configuration before the check. Adding `test/**` to the patterns selects helpers without tests, which already count as incomplete discovery.

**Consequences.** Projects configured with an earlier version can see exit code 2 until they add or exclude the listed files. Tests registered through a wrapper, a loop or an imported helper are not recognized.
