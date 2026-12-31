const { realpath } = require("node:fs/promises");
const core = require("./core.cjs");

async function targetFor(folder, configured) {
  const root = await realpath(folder);
  const cli = await core.resolveCli(root);
  return { root, cli, node: await core.findNode({ root, configured }) };
}

/** Survivors of the latest saved report. Reads only, runs no project code. */
async function inspect(folder) {
  const target = await targetFor(folder);
  return core.survivors(target.root, await core.loadReport(target));
}

/** Registers commands only. Nothing runs until the user invokes one. */
function activate(context, vscode = require("vscode")) {
  const { workspace, window, commands, languages, env, Uri, Range, Selection } = vscode;
  const diagnostics = languages.createDiagnosticCollection("ouput fault_");
  const channel = window.createOutputChannel("ouput fault_");
  const documents = new Map();
  let revision = 0;
  let running = null;
  let disposed = false;

  const forget = (uri) => {
    revision++;
    diagnostics.delete(uri);
  };
  // A run can outlive the window. Its channel is closed by then.
  const log = (lines) => {
    if (!disposed) channel.appendLine(Array.isArray(lines) ? lines.join("\n") : lines);
  };
  const notify = (message, actions = {}, level = "showInformationMessage") => {
    if (disposed) return;
    void window[level](message, ...Object.keys(actions)).then((choice) => actions[choice]?.());
  };
  const showOutput = { "Show Output": () => channel.show(true) };
  const setting = (name) => workspace.getConfiguration("fault").get(name);
  const dirty = (uri) =>
    workspace.textDocuments.some((d) => d.isDirty && d.uri.toString() === uri.toString());

  async function pickFolder() {
    const roots = workspace.workspaceFolders ?? [];
    if (!roots.length) {
      notify("Open a trusted project folder first.", {}, "showWarningMessage");
      return;
    }
    const folder = roots.length === 1 ? roots[0] : await window.showWorkspaceFolderPick();
    return folder?.uri.scheme === "file" ? folder : undefined;
  }

  /** The selected folder with its locally installed CLI. */
  async function pickTarget() {
    const folder = await pickFolder();
    if (!folder) return;
    return { folder, ...(await targetFor(folder.uri.fsPath, setting("nodePath"))) };
  }

  async function confirm(message, detail, ...actions) {
    return window.showWarningMessage(message, { modal: true, detail }, ...actions);
  }

  /** One project execution at a time, always cancellable with its whole process tree. */
  async function execute(title, target, args, options = {}) {
    if (running) throw new Error("A run is already in progress. Cancel it or wait.");
    const controller = new AbortController();
    running = controller;
    try {
      return await window.withProgress(
        { location: vscode.ProgressLocation.Notification, title, cancellable: true },
        (_progress, token) => {
          token.onCancellationRequested(() => controller.abort());
          return core.run(target, args, { ...options, signal: controller.signal });
        },
      );
    } finally {
      running = null;
    }
  }

  async function publish(target, report) {
    const current = ++revision;
    diagnostics.clear();
    const result = await core.survivors(target.root, report);
    if (current !== revision) throw new Error("Workspace changed. Inspect the report again.");
    let shown = 0;
    for (const [file, items] of result.files) {
      const uri = Uri.joinPath(target.folder.uri, file);
      if (dirty(uri)) {
        result.skipped += items.length;
        continue;
      }
      diagnostics.set(
        uri,
        items.map((item) => {
          const diagnostic = new vscode.Diagnostic(
            new Range(item.line, item.start, item.line, item.end),
            item.message,
            item.detectedBy
              ? vscode.DiagnosticSeverity.Information
              : vscode.DiagnosticSeverity.Warning,
          );
          diagnostic.source = "ouput fault_";
          diagnostic.code = item.id;
          return diagnostic;
        }),
      );
      shown += items.length;
    }
    if (shown) await commands.executeCommand("workbench.actions.view.problems");
    return result.hasMutations
      ? `${shown} survivors shown, ${result.skipped} skipped.`
      : "No mutation results.";
  }

  async function open(target, item) {
    const path = await core.locate(target.root, item.file);
    if (!path) {
      notify(`${item.file} is missing or outside the project files.`, {}, "showWarningMessage");
      return;
    }
    const uri = Uri.joinPath(target.folder.uri, item.file);
    const editor = await window.showTextDocument(await workspace.openTextDocument(uri), {
      preview: true,
    });
    if (item.line === undefined) return;
    if (dirty(uri) || !(await core.matches(target.root, item))) {
      notify(`${item.file} changed since this run. Verify again for a current line.`, {});
      return;
    }
    const range = new Range(item.line, item.start, item.line, item.end);
    editor.selection = new Selection(range.start, range.end);
    editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  }

  async function showFindings(target, report) {
    const items = [];
    let group;
    for (const finding of core.findings(report)) {
      if (finding.group !== group)
        items.push({ label: (group = finding.group), kind: vscode.QuickPickItemKind.Separator });
      items.push({ ...finding, finding });
    }
    if (!items.length) return notify(`${report.id}: no findings (${report.status}).`);
    const choice = await window.showQuickPick(items, {
      title: `${report.id} (${report.status})`,
      placeHolder: "Select a finding to open its file",
      matchOnDescription: true,
    });
    if (!choice) return;
    if (choice.finding.file) return open(target, choice.finding);
    log([`${choice.label}  ${choice.description}`, choice.detail]);
    channel.show(true);
  }

  async function pickRun(target, title) {
    const runs = await core.listRuns(target.root);
    if (!runs.length) {
      notify("No saved run in this folder. Run Verification first.", {}, "showWarningMessage");
      return;
    }
    const choice = await window.showQuickPick(
      runs.map((r) => ({ label: r.id, description: r.time.toLocaleString() })),
      { title, placeHolder: "Saved runs, newest first" },
    );
    return choice?.label;
  }

  const handlers = {
    async "missedcase.inspect"() {
      const target = await pickTarget();
      if (!target) return;
      const report = await core.loadReport(target);
      const result = await publish(target, report);
      notify(`${report.id} (${report.status}). ${result}`, {
        "Show Findings": () => guard(() => showFindings(target, report)),
      });
    },

    async "fault.findings"() {
      const target = await pickTarget();
      if (target) await showFindings(target, await core.loadReport(target));
    },

    async "fault.doctor"() {
      const target = await pickTarget();
      if (!target) return;
      log([`Doctor  ${target.root}`, `Node executable  ${target.node}`, `CLI  ${target.cli}`]);
      const data = core.parseJson(
        await core.run(target, ["doctor", "--json"], { timeoutMs: 60000 }),
      );
      log([
        `CLI version  ${data.version}`,
        ...data.checks.map((c) => `${c.ok ? "ok" : "!"}  ${c.name}  ${c.detail}`),
      ]);
      const failed = data.checks.filter((c) => !c.ok).length;
      if (failed) channel.show(true);
      notify(
        failed
          ? `${failed} installation checks need attention.`
          : `Installation ready (CLI ${data.version}).`,
        showOutput,
        failed ? "showWarningMessage" : "showInformationMessage",
      );
    },

    async "fault.init"() {
      const target = await pickTarget();
      if (!target) return;
      const choice = await confirm(
        `Create missedcase.json in ${target.folder.name}?`,
        "Runs fault init with the local CLI. An existing file is never overwritten.",
        "Create",
      );
      if (choice !== "Create") return;
      const data = core.parseJson(await core.run(target, ["init", "--json"], { timeoutMs: 30000 }));
      await window.showTextDocument(
        await workspace.openTextDocument(Uri.joinPath(target.folder.uri, data.file)),
      );
      notify(`Created ${data.file}. Review the selected test files, then check the installation.`);
    },

    async "fault.verify"() {
      const target = await pickTarget();
      if (!target) return;
      const profile = setting("profile");
      const unsaved = workspace.textDocuments.filter(
        (d) => d.isDirty && d.uri.scheme === "file",
      ).length;
      const choice = await confirm(
        `Run verification in ${target.folder.name}?`,
        "This executes project code (tests, configuration and dependencies) with your account's " +
          "permissions. Temporary copies are not a security sandbox.\n\n" +
          `Profile: ${profile === "project" ? "from the project configuration" : profile}.` +
          (unsaved ? `\n${unsaved} unsaved files are not included.` : ""),
        "Check Last Commit",
        "Check Working Changes",
      );
      if (!choice) return;
      const args = core.checkArgs({
        scope: choice === "Check Working Changes" ? "worktree" : "head",
        profile,
        timeoutSeconds: setting("timeoutSeconds"),
      });
      log(`> fault ${args.join(" ")}`);
      const report = core.checkReport(
        core.parseJson(await execute("ouput fault_: executing project code", target, args)),
      );
      log(core.summarize(report));
      const result = await publish(target, report);
      notify(
        `${report.id} (${report.status}). ${result}`,
        { "Show Findings": () => guard(() => showFindings(target, report)), ...showOutput },
        report.exitCode ? "showWarningMessage" : "showInformationMessage",
      );
    },

    async "fault.explain"() {
      const target = await pickTarget();
      if (!target) return;
      const id = await pickRun(target, "Explain a saved run");
      if (!id) return;
      const data = core.parseJson(
        await core.run(target, ["explain", id, "--json"], { timeoutMs: 30000 }),
      );
      log(core.explanation(data));
      channel.show(true);
    },

    async "fault.replay"() {
      const target = await pickTarget();
      if (!target) return;
      const id = await pickRun(target, "Replay a saved run");
      if (!id) return;
      const saved = await core.loadReport(target, id);
      const choice = await confirm(
        `Replay ${id}?`,
        "This executes project code again with your account's permissions. " +
          "Replay only runs you trust.",
        "Replay",
      );
      if (choice !== "Replay") return;
      const args = ["replay", id, "--json", ...(saved.settings.scan ? ["--scan"] : [])];
      log(`> fault ${args.join(" ")}`);
      const report = core.checkReport(
        core.parseJson(await execute(`ouput fault_: replaying ${id}`, target, args)),
      );
      log(["Replay matched the saved observations.", ...core.summarize(report)]);
      notify(`Replay matched ${report.id} (${report.status}).`, showOutput);
    },

    async "fault.openReport"() {
      const target = await pickTarget();
      if (!target) return;
      const id = await pickRun(target, "Open a run as public evidence");
      if (!id) return;
      const format = await window.showQuickPick(
        [
          { label: "Markdown summary", description: "read-only editor", format: "markdown" },
          {
            label: "HTML report…",
            description: "save a file; review its values before sharing",
            format: "html",
          },
        ],
        { title: id },
      );
      if (!format) return;
      const content = await core.formatReport(target, id, format.format);
      if (format.format === "markdown") {
        const uri = Uri.from({ scheme: "fault-report", path: `${id}.md` });
        documents.set(uri.toString(), content);
        await window.showTextDocument(await workspace.openTextDocument(uri), { preview: true });
        return;
      }
      const file = await window.showSaveDialog({
        defaultUri: Uri.joinPath(target.folder.uri, `fault-${id}.html`),
        filters: { HTML: ["html"] },
      });
      if (!file) return;
      await workspace.fs.writeFile(file, Buffer.from(content));
      notify(`Saved ${id}.`, { "Open in Browser": () => env.openExternal(file) });
    },

    async "fault.demo"() {
      const target = await pickTarget();
      if (!target) return;
      channel.show(true);
      const result = await execute("ouput fault_: running the synthetic demo", target, ["demo"], {
        onOutput: (chunk) => !disposed && channel.append(chunk),
      });
      core.interrupted(result);
      if (result.code !== 0)
        throw new Error(`The demo stopped with exit ${result.code}. See the output channel.`);
      notify("Demo finished. It used a temporary synthetic project.", showOutput);
    },
  };

  async function guard(action) {
    if (!workspace.isTrusted) {
      notify("ouput fault_ runs nothing in an untrusted workspace.", {}, "showWarningMessage");
      return;
    }
    try {
      await action();
    } catch (error) {
      if (error.code === "CANCELLED") {
        log("Cancelled.");
        notify("Run cancelled. Temporary copies may remain in the system temp folder.");
        return;
      }
      log([`Error  ${error.message}`, ...(error.detail ? [error.detail] : [])]);
      notify(error.message, showOutput, "showErrorMessage");
    }
  }

  context.subscriptions.push(
    // First, so a closing window stops project processes before anything else is torn down.
    {
      dispose: () => {
        disposed = true;
        running?.abort();
      },
    },
    diagnostics,
    channel,
    workspace.registerTextDocumentContentProvider("fault-report", {
      provideTextDocumentContent: (uri) => documents.get(uri.toString()) ?? "",
    }),
    // Output channels and previews are documents too. Only real file edits make results stale.
    workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
      if (document.uri.scheme === "file" && contentChanges.length) forget(document.uri);
    }),
    workspace.onDidDeleteFiles(({ files }) => files.forEach(forget)),
    workspace.onDidRenameFiles(({ files }) => files.forEach(({ oldUri }) => forget(oldUri))),
    ...Object.entries(handlers).map(([id, handler]) =>
      commands.registerCommand(id, () => guard(handler)),
    ),
  );
}

module.exports = { activate, inspect };
