# Questions and answers

**What does Fault add to a normal test suite?**
A second opinion that the author of the change could not see, and a measurement of which small bugs your suite would let through.

**Who writes the held-out examples?**
A person or a separate agent that has the specification but not the implementation. `fault design` can expand a reviewed decision table into boundary cases. Fault never derives expected answers from the code under review.

**Where do I keep them?**
Outside the repository and outside anything the authoring agent can read, such as another account or a CI secret store. A file ignored by Git is still readable on disk. See [Verification](VERIFICATION.md).

**What is the difference between `verification-gap` and `visible-failure`?**
In a `verification-gap` the visible examples passed and an independent one failed. In a `visible-failure` the code already fails the examples everyone could see.

**Why is my result `inconclusive`?**
The check could not finish reliably. Common causes are a control that failed, an import that did not load, a timeout or two runs that disagreed. Fault does not turn missing evidence into a pass.

**Everything passed. Why is the exit code 2?**
Some work did not finish, so Fault does not call the check complete. The `Partial` line says what is missing. A common cause is a file with more mutations than the default limit of 12. Check only your change with `--diff`, or raise `--max-mutants`.

**Fault says that tests are outside `suite.files`.**
Those files register tests that Fault would not run, so it reports them instead of passing without them. Add them to `suite.files`, or leave them out there with a pattern such as `"!e2e/**"`.

**What does `--diff` compare with?**
The commit's parent, or the common ancestor with `--base`. A repository's first commit has no parent, so the check covers every file.

**Does it work with TypeScript?**
`check` supports TypeScript through your runner, and direct calls work for files Node can load with type stripping. `evaluate` needs a module that Node can import directly.

**How long does it take?**
It depends on your suite, because each mutation reruns it in a new process. Start with `--diff` and `--profile quick`. `--timeout`, `--max-mutants` and `--max-processes` set hard limits, and unfinished work is listed in the report.

**A mutation survived. Is that a bug?**
No. It means your suite did not notice that edit. Decide whether the requirement covers it, then add an assertion or record it as equivalent.

**Can an agent read Fault's reports?**
Yes, the public ones, through the CLI, the skill or the read-only MCP server. Private receipts and holdouts are never part of those reports.

**Does it work offline?**
Yes, after installation.

**Which Node versions are supported?**
24.12 and later. Node 22 lacks a permission flag that the coverage step uses, and it reaches end of life in April 2027.

**`npx fault` says it could not determine an executable.**
npm did not find a local install and resolved the bare name to an unrelated package. Install `@madebyouput/fault` in the project first.
