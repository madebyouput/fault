# Security policy

ouput fault_ is designed for **trusted repositories**. Security fixes target the latest 0.x release and the main branch. Report a suspected security issue through [private vulnerability reporting](https://github.com/madebyouput/fault/security/advisories/new). Include the version, platform and a minimal synthetic example. Avoid public issues for sensitive reports. Never send credentials, real customer inputs or raw reports.

## Execution boundary

- Review project code, test runners, configs and dependencies before use. Temporary copies protect ordinary edits. They share your account's privileges. Test runners may load plugins, spawn children, use the network or write outside a copy.
- Pure export workers use Node permissions and a reduced environment. Node releases differ in network restrictions. For sensitive work, disable network access at the host and use a disposable runner without credentials. A process timeout is a resource limit.
- Prefer `"dependencies": "none"` for self-contained exports. Local mode for dependencies links the checkout's installed packages into copies. The CLI never installs a historical dependency graph.
- Use `pull_request` with read-only permissions, no persisted credentials, secrets or privileged caches. Never run a fork's code through a privileged `pull_request_target` job.
- Treat reports as untrusted data. Inspect the local checkout and configuration before replay. Omit personal information from criteria, values, test names and captures. Best-effort checks can miss private information.
- Keep `.missedcase/` private. CI summaries and artifacts can be visible to others. Review the selected data before enabling uploads. Remove local evidence and expired hosted artifacts separately.

## What leaves your machine

Fault has no telemetry and contacts no service during a check. `post-review` sends a draft you inspected to the GitHub API, only when you run it with `GITHUB_TOKEN` set. Test runners and project code can use the network on their own.

Install by the scoped name `@madebyouput/fault`. The bare npm name `fault` belongs to an unrelated package.

## Independent verification

Keep the evaluator binary, specification, controls and holdouts under separate access control. Never pass hidden fixtures, private replay receipts or their paths to the developer agent. Private records are plaintext and contain arguments, expected answers and observed values. Store only synthetic examples in an evaluator-only directory, review operating system permissions and remove expired records. Filters cannot recognize all sensitive content. Use trusted code only. See [private replay](docs/VERIFICATION.md#replay-private-evidence).

A saved report, learning record or receipt includes consistency checks that cannot authenticate the writer. Do not reuse untrusted caches. The public CI action makes full artifact upload opt-in. Its job summary still contains public evidence.
