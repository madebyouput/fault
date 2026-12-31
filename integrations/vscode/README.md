# ouput fault_ for VS Code

Passing tests is not proof. Run the [ouput fault_](https://github.com/madebyouput/fault) CLI installed in your project and review what its verification found, without leaving the editor.

The extension uses the Problems panel, quick picks, notifications and one output channel. It has no webview, sidebar, telemetry or runtime dependencies, and it sends nothing to external services. Nothing runs until you choose a command.

## Before you start

- A trusted local Git repository, opened at its root.
- Node.js 24.12 or newer.
- A reviewed build of `@madebyouput/fault` installed as a dev dependency of that folder. The extension never downloads or installs a CLI. If the scoped package is absent, it accepts a local `missedcase` package.

## Commands

All appear in the Command Palette under **ouput fault_**.

| Command | What it does | Runs project code |
| --- | --- | --- |
| Check Installation | `fault doctor`, with the Node and CLI paths used | No |
| Initialize Project… | `fault init` after you confirm. Existing files are kept | No |
| Run Verification… | `fault check` on the last commit or your working changes, after you confirm | **Yes** |
| Inspect Latest Report | Lists surviving mutations in Problems | No |
| Show Findings | Regressions, failing cases, property violations, a failing suite, thresholds, survivors and unfinished work. Select one to open its file | No |
| Explain Run… | `fault explain` for a saved run, in the output channel | No |
| Replay Run… | `fault replay` after you confirm | **Yes** |
| Open Report as Public Evidence… | A read-only Markdown summary, or an HTML report saved where you choose | No |
| Run Demo | `fault demo` on a synthetic project in a temporary folder | No. It runs the demo's own sample code |

Runs can be cancelled from the progress notification. Cancelling kills the CLI and the processes it started. Temporary copies may remain in your system temp folder.

## Reading the results

In Problems, a **warning** means your original tests did not notice a deliberate edit. An **informational** entry means an added case did notice it. Neither proves a real bug.

Locations appear only for files that still match what the run saw. Missing, changed and unsaved files are counted as skipped, and editing a file clears its entries. LF runs also match CRLF checkouts. Failing cases record no line, so selecting one opens the file without pointing at a line. Changes made outside the editor to a closed file are picked up the next time you inspect.

Exported reports contain file names, case criteria, inputs and observed values. Read them before sharing.

## Settings

| Setting | Default | Meaning |
| --- | --- | --- |
| `fault.profile` | `project` | `quick`, `standard`, `deep` or `local` budget. Limits in your project configuration still apply |
| `fault.timeoutSeconds` | `0` | Time limit for Run Verification. `0` keeps the profile limit |
| `fault.nodePath` | empty | Absolute path to Node, for when the editor's PATH lacks it. User or machine setting only |

## Safety

Run Verification and Replay execute your tests, configuration and dependencies with your account's permissions. Temporary copies are not a sandbox. Use only projects you trust, and read the [security policy](https://github.com/madebyouput/fault/blob/main/SECURITY.md).

- The extension is disabled in untrusted and virtual workspaces.
- It starts Node by absolute path, ignoring any copy inside the workspace.
- On Windows it stops the CLI from running programs such as a `git.exe` placed in the project.
- It reads public reports through the CLI. It never passes hidden example files or private replay records. Independent evaluation stays in the [terminal](https://github.com/madebyouput/fault/blob/main/docs/VERIFICATION.md), under the reviewer's control.

## Install from source

Packaging downloads VSCE from npm. From `integrations/vscode`:

```sh
npx --yes @vscode/vsce@4.1.1 package --no-dependencies --out fault.vsix
code --install-extension fault.vsix
```

Disable the legacy MissedCase extension first. Both register the `missedcase.inspect` command, which this extension keeps so existing keybindings work.

Remote windows have not been tested.
