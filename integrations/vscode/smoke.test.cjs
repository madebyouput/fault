const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} = require("node:fs");
const { tmpdir } = require("node:os");
const { delimiter, dirname, join, relative, resolve } = require("node:path");
const core = require("./core.cjs");
const { activate, inspect } = require("./extension.cjs");
const manifest = require("./package.json");

const repository = resolve(__dirname, "../..");
const windows = process.platform === "win32";

function temporary(t) {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "missedcase-editor-")));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  return dir;
}

function gitIn(cwd) {
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "core.hooksPath=none",
        "-c",
        "core.autocrlf=false",
        "-c",
        "commit.gpgsign=false",
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=test@example.invalid",
        ...args,
      ],
      { cwd, encoding: "utf8" },
    );
  git("init", "-q");
  return git;
}

/** Link the built fork where npm would install it. */
function install(cwd) {
  const scope = join(cwd, "node_modules", "@madebyouput");
  mkdirSync(scope, { recursive: true });
  symlinkSync(repository, join(scope, "fault"), "junction");
}

/** A CLI stand-in for process behavior the real CLI cannot be asked to show on demand. */
function fakeCli(cwd, source) {
  const dist = join(cwd, "node_modules", "@madebyouput", "fault", "dist");
  mkdirSync(dist, { recursive: true });
  writeFileSync(join(dist, "cli.js"), source);
  return join(dist, "cli.js");
}

/**
 * Synthetic project: the second commit breaks a boundary in fee.mjs, and the suite only
 * observes limit.mjs away from its boundary, so a mutation survives there.
 */
function regressedProject(t) {
  const cwd = temporary(t);
  const git = gitIn(cwd);
  const fee = (op) => `export const fee = cents => cents ${op} 5000 ? 0 : 500;\n`;
  writeFileSync(join(cwd, ".gitignore"), "node_modules/\n");
  writeFileSync(join(cwd, "limit.mjs"), "export const accept = x => x <= 18;\n");
  writeFileSync(join(cwd, "fee.mjs"), fee(">="));
  writeFileSync(
    join(cwd, "missedcase.json"),
    JSON.stringify({
      version: 1,
      dependencies: "none",
      include: ["limit.mjs"],
      limits: { repetitions: 2, maxMutants: 1 },
      suite: {
        runner: "probe",
        tests: [{ id: "early", module: "limit.mjs", export: "accept", args: [17], expected: true }],
      },
      cases: [
        {
          id: "free-delivery",
          module: "fee.mjs",
          export: "fee",
          criterion: "Delivery is free from 5000 cents inclusive.",
          args: [5000],
          expected: 0,
          control: { args: [100], expected: 500 },
        },
      ],
    }),
  );
  git("add", ".");
  git("commit", "-qm", "Add rules");
  writeFileSync(join(cwd, "fee.mjs"), fee(">"));
  git("commit", "-qam", "Change fee");
  install(cwd);
  return cwd;
}

test("load a real saved survivor and skip stale source", async (t) => {
  const cwd = temporary(t);
  const git = gitIn(cwd);
  const file = "limit.mjs";
  const source = "export const accept = x => x <= 18;\n";
  writeFileSync(join(cwd, file), source);
  writeFileSync(
    join(cwd, "missedcase.json"),
    JSON.stringify({
      version: 1,
      dependencies: "none",
      limits: { repetitions: 2, maxMutants: 1 },
      suite: {
        runner: "probe",
        tests: [{ id: "early", module: file, export: "accept", args: [17], expected: true }],
      },
    }),
  );
  git("add", file, "missedcase.json");
  git("commit", "-qm", "Add limit");
  mkdirSync(join(cwd, "node_modules"));
  const pkg = join(cwd, "node_modules", "missedcase");
  symlinkSync(repository, pkg, "junction");
  await assert.rejects(inspect(cwd), /No saved run/);
  execFileSync(process.execPath, [join(pkg, "dist", "cli.js"), "check"], { cwd });
  const report = await inspect(cwd);
  assert.equal(report.skipped, 0);
  const [item] = report.files.get(file);
  assert.equal(item.line, 0);
  assert.equal(source.slice(item.start, item.end), "<=");
  assert.match(item.message, /Original suite missed/);
  const scope = join(cwd, "node_modules", "@madebyouput");
  mkdirSync(scope);
  const scoped = join(scope, "fault");
  mkdirSync(scoped);
  await assert.rejects(inspect(cwd), "a broken scoped installation cannot fall back silently");
  rmSync(scoped, { recursive: true });
  symlinkSync(repository, scoped, "junction");
  assert.deepEqual(await inspect(cwd), report);
  writeFileSync(join(cwd, file), source.replace("<=", "<"));
  const stale = await inspect(cwd);
  assert.equal(stale.skipped, 1);
  assert.equal(stale.files.size, 0);
});

test("read, explain, export and replay a real failing run", async (t) => {
  const cwd = regressedProject(t);
  const target = {
    root: cwd,
    cli: await core.resolveCli(cwd),
    node: await core.findNode({ root: cwd }),
  };
  assert.deepEqual(await core.listRuns(cwd), []);
  const args = core.checkArgs({ scope: "head", profile: "project", timeoutSeconds: 0 });
  assert.deepEqual(args, ["check", "--json"]);
  const result = await core.run(target, args);
  assert.equal(result.code, 1);
  const report = core.checkReport(core.parseJson(result));
  assert.deepEqual(await core.loadReport(target), report);
  assert.deepEqual(await core.loadReport(target, report.id), report);
  assert.deepEqual(
    (await core.listRuns(cwd)).map((r) => r.id),
    [report.id],
  );

  const found = core.findings(report);
  assert.deepEqual(
    found.map((f) => [f.group, f.file]),
    [
      ["Regressions", "fee.mjs"],
      ["Surviving mutations", "limit.mjs"],
    ],
  );
  assert.equal(found[0].line, undefined, "cases carry no location, so none is invented");
  assert.equal(await core.matches(cwd, found[1]), true);
  assert.match(core.summarize(report).join("\n"), /free-delivery {2}regression/);

  const explained = core.parseJson(await core.run(target, ["explain", report.id, "--json"]));
  assert.match(core.explanation(explained).join("\n"), /failed \(exit 1\)/);
  assert.match(await core.formatReport(target, report.id, "markdown"), /## ouput fault_ · failed/);
  assert.match(await core.formatReport(target, report.id, "html"), /^<!doctype html>/);
  const replayed = core.parseJson(await core.run(target, ["replay", report.id, "--json"]));
  assert.equal(replayed.id, report.id);

  await assert.rejects(core.loadReport(target, "../secret"), /Invalid run ID/);
  await assert.rejects(core.loadReport(target, `MC-${"0".repeat(20)}`), /No saved run/);
  await assert.rejects(core.formatReport(target, `MC-${"0".repeat(20)}`, "html"), /No saved run/);
});

test("build check arguments only from known values", () => {
  assert.deepEqual(core.checkArgs({ scope: "worktree", profile: "quick", timeoutSeconds: 90 }), [
    "check",
    "--json",
    "--worktree",
    "--diff",
    "--profile",
    "quick",
    "--timeout",
    "90000",
  ]);
  assert.deepEqual(
    core.checkArgs({ scope: "head", profile: "--record=x", timeoutSeconds: "5; calc" }),
    ["check", "--json"],
  );
});

test("require a local installation", async (t) => {
  const cwd = temporary(t);
  await assert.rejects(core.resolveCli(cwd), { code: "NOT_INSTALLED" });
});

test("never take Node from the workspace", async (t) => {
  const outer = temporary(t);
  const root = join(outer, "project");
  const bin = join(root, "node_modules", ".bin");
  mkdirSync(bin, { recursive: true });
  const name = windows ? "node.exe" : "node";
  copyFileSync(process.execPath, join(root, name));
  copyFileSync(process.execPath, join(bin, name));
  symlinkSync(bin, join(outer, "linked"), "junction");
  const planted = [".", "node_modules/.bin", "", root, bin, join(outer, "linked")];
  if (windows) planted.push(root.toUpperCase(), `"${root}"`);
  const real = dirname(process.execPath);
  assert.equal(
    await core.findNode({ root, path: [...planted, real].join(delimiter) }),
    join(real, name),
  );
  await assert.rejects(core.findNode({ root, path: planted.join(delimiter) }), { code: "NO_NODE" });
  await assert.rejects(core.findNode({ root, configured: name }), { code: "NO_NODE" });
});

test("a git.exe planted in the project is not executed", {
  skip: !windows && "Windows searches the current directory for bare names",
}, async (t) => {
  // Some shells set this already, which would hide the problem.
  const inherited = process.env.NoDefaultCurrentDirectoryInExePath;
  delete process.env.NoDefaultCurrentDirectoryInExePath;
  t.after(() => {
    if (inherited !== undefined) process.env.NoDefaultCurrentDirectoryInExePath = inherited;
  });
  const cwd = regressedProject(t);
  // Node under another name prints its own version for --version, so it is easy to recognize.
  copyFileSync(process.execPath, join(cwd, "git.exe"));
  copyFileSync(process.execPath, join(cwd, "node.exe"));
  const probe = join(cwd, "probe.cjs");
  writeFileSync(
    probe,
    `const { spawnSync } = require("node:child_process");
      const out = spawnSync("git", ["--version"], { encoding: "utf8" }).stdout;
      console.log(JSON.stringify({ out }));`,
  );
  const unprotected = spawnSync(process.execPath, [probe], { cwd, encoding: "utf8" });
  assert.equal(JSON.parse(unprotected.stdout).out.trim(), process.version, "the plant is live");

  const node = await core.findNode({ root: cwd });
  const through = core.parseJson(await core.run({ root: cwd, cli: probe, node }, []));
  assert.match(through.out, /^git version/);
  const target = { root: cwd, cli: await core.resolveCli(cwd), node };
  const doctor = core.parseJson(await core.run(target, ["doctor", "--json"]));
  assert.match(doctor.checks.find((c) => c.name === "Git").detail, /^git version/);
});

test("open only regular files inside the project", async (t) => {
  const outer = temporary(t);
  const root = join(outer, "project");
  mkdirSync(join(root, ".missedcase"), { recursive: true });
  mkdirSync(join(root, "node_modules"), { recursive: true });
  mkdirSync(join(outer, "private"));
  for (const file of ["a.js", ".missedcase/replay.json", "node_modules/x.js"])
    writeFileSync(join(root, file), "1\n");
  writeFileSync(join(outer, "private", "holdout.json"), "{}\n");
  symlinkSync(join(outer, "private"), join(root, "linked"), "junction");
  symlinkSync(join(root, ".missedcase"), join(root, "alias"), "junction");
  assert.equal(await core.locate(root, "a.js"), join(root, "a.js"));
  for (const file of [
    "../private/holdout.json",
    "linked/holdout.json",
    "alias/replay.json",
    ".missedcase/replay.json",
    "node_modules/x.js",
    "C:/Windows/win.ini",
    "/etc/passwd",
    "a.js:stream",
    "missing.js",
    undefined,
  ])
    assert.equal(await core.locate(root, file), null, String(file));
});

test("cancelling kills the whole process tree", async (t) => {
  const cwd = temporary(t);
  const beacon = join(cwd, "grandchild.pid");
  // Detached, so only walking the tree reaches it: CLI workers lead their own groups on POSIX, and
  // on Windows Node would otherwise end a child with its parent and hide a missing tree kill.
  const cli = fakeCli(
    cwd,
    `const { spawn } = require("node:child_process");
    const code = "require('node:fs').writeFileSync(process.argv[1], String(process.pid)); setInterval(() => {}, 1000)";
    spawn(process.execPath, ["-e", code, ${JSON.stringify(beacon)}], {
      detached: true,
      stdio: "ignore",
    });
    setInterval(() => {}, 1000);`,
  );
  const controller = new AbortController();
  const pending = core.run({ root: cwd, cli, node: process.execPath }, [], {
    signal: controller.signal,
  });
  const wait = () => new Promise((done) => setTimeout(done, 50));
  while (!existsSync(beacon) || !readFileSync(beacon, "utf8")) await wait();
  const pid = Number(readFileSync(beacon, "utf8"));
  controller.abort();
  const result = await pending;
  assert.equal(result.cancelled, true);
  assert.throws(() => core.parseJson(result), { code: "CANCELLED" });
  const alive = () => {
    try {
      return process.kill(pid, 0);
    } catch {
      return false;
    }
  };
  for (let i = 0; i < 100 && alive(); i++) await wait();
  assert.equal(alive(), false);
});

/** Just enough of the VS Code API to drive the registered commands. */
function editor(root, { trusted = true } = {}) {
  const uri = (fsPath, scheme = "file") => ({
    scheme,
    fsPath,
    toString: () => `${scheme}:${fsPath}`,
  });
  const state = {
    commands: new Map(),
    diagnostics: new Map(),
    messages: [],
    output: [],
    opened: [],
    answers: [],
    picks: [],
    settings: { profile: "project", timeoutSeconds: 0, nodePath: "" },
    documents: [],
    providers: {},
    listeners: {},
    prompts: 0,
  };
  const listen = (name) => (listener) => {
    state.listeners[name] = listener;
    return { dispose() {} };
  };
  const message = async (text, options) => {
    state.messages.push(text);
    if (!options?.modal) return;
    state.prompts++;
    return state.answers.shift();
  };
  class Range {
    constructor(line, start, endLine, end) {
      Object.assign(this, {
        start: { line, character: start },
        end: { line: endLine, character: end },
      });
    }
  }
  const api = {
    workspace: {
      isTrusted: trusted,
      workspaceFolders: [{ name: "project", uri: uri(root) }],
      textDocuments: state.documents,
      getConfiguration: () => ({ get: (name) => state.settings[name] }),
      registerTextDocumentContentProvider: (scheme, provider) => {
        state.providers[scheme] = provider;
        return { dispose() {} };
      },
      onDidChangeTextDocument: listen("change"),
      onDidDeleteFiles: listen("delete"),
      onDidRenameFiles: listen("rename"),
      openTextDocument: async (target) => ({ uri: target }),
    },
    window: {
      createOutputChannel: () => {
        let closed = false;
        const write = (text) => {
          if (closed) throw Error("Channel has been closed");
          state.output.push(text);
        };
        return { appendLine: write, append: write, show() {}, dispose: () => (closed = true) };
      },
      showInformationMessage: message,
      showWarningMessage: message,
      showErrorMessage: message,
      showQuickPick: async (items) => {
        const wanted = state.picks.shift();
        return wanted === undefined ? undefined : items.find((i) => i.label.startsWith(wanted));
      },
      withProgress: (_options, task) => task({}, { onCancellationRequested() {} }),
      showTextDocument: async (document) => {
        const opened = { uri: document.uri, revealRange: (range) => (opened.range = range) };
        state.opened.push(opened);
        return opened;
      },
      showSaveDialog: async (options) => options.defaultUri,
    },
    commands: {
      registerCommand: (id, handler) => {
        state.commands.set(id, handler);
        return { dispose() {} };
      },
      executeCommand: async () => {},
    },
    languages: {
      createDiagnosticCollection: () => ({
        set: (target, items) => state.diagnostics.set(target.toString(), items),
        delete: (target) => state.diagnostics.delete(target.toString()),
        clear: () => state.diagnostics.clear(),
        dispose() {},
      }),
    },
    env: { openExternal: async () => true },
    Uri: {
      joinPath: (base, ...parts) => uri(join(base.fsPath, ...parts)),
      from: ({ scheme, path }) => uri(path, scheme),
    },
    Range,
    Selection: class {},
    Diagnostic: class {
      constructor(range, text, severity) {
        Object.assign(this, { range, message: text, severity });
      }
    },
    DiagnosticSeverity: { Warning: 1, Information: 2 },
    ProgressLocation: { Notification: 15 },
    QuickPickItemKind: { Separator: -1 },
    TextEditorRevealType: { InCenterIfOutsideViewport: 2 },
  };
  api.workspace.fs = {
    writeFile: async (target, bytes) => writeFileSync(target.fsPath, bytes),
  };
  const subscriptions = [];
  activate({ subscriptions }, api);
  state.close = () => subscriptions.forEach((s) => s.dispose());
  state.invoke = (id) => state.commands.get(id)();
  state.api = api;
  state.uri = (file) => uri(join(root, file)).toString();
  return state;
}

test("activation only registers the contributed commands", (t) => {
  const cwd = temporary(t);
  const state = editor(cwd);
  assert.deepEqual(
    [...state.commands.keys()].sort(),
    manifest.contributes.commands.map((c) => c.command).sort(),
  );
  assert.ok(state.commands.has("missedcase.inspect"));
  assert.equal(manifest.activationEvents, undefined);
  assert.deepEqual(state.messages, []);
  assert.deepEqual(state.output, []);
});

test("run nothing in an untrusted workspace", async (t) => {
  const cwd = temporary(t);
  const marker = join(cwd, "ran");
  fakeCli(cwd, `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "yes");`);
  const state = editor(cwd, { trusted: false });
  for (const id of state.commands.keys()) await state.invoke(id);
  assert.equal(existsSync(marker), false);
  assert.equal(state.prompts, 0);
  assert.equal(state.messages.length, state.commands.size);
  assert.match(state.messages[0], /untrusted/);
});

test("drive the commands against a real project", async (t) => {
  const cwd = regressedProject(t);
  const state = editor(cwd);
  const last = () => state.messages.at(-1);
  const runs = () => core.listRuns(cwd);

  await state.invoke("fault.verify");
  assert.equal(state.prompts, 1);
  assert.deepEqual(await runs(), [], "a dismissed confirmation runs nothing");

  state.answers.push("Check Last Commit");
  await state.invoke("fault.verify");
  const [{ id }] = await runs();
  assert.match(last(), new RegExp(`${id} \\(failed\\)\\. 1 survivors shown, 0 skipped`));
  const [diagnostic] = state.diagnostics.get(state.uri("limit.mjs"));
  assert.equal(diagnostic.severity, 1);

  const change = (scheme) =>
    state.listeners.change({
      document: { uri: { scheme, toString: () => state.uri("limit.mjs") } },
      contentChanges: [{}],
    });
  change("output");
  assert.equal(state.diagnostics.size, 1);
  change("file");
  assert.equal(state.diagnostics.size, 0);

  state.documents.push({
    isDirty: true,
    uri: { scheme: "file", toString: () => state.uri("limit.mjs") },
  });
  await state.invoke("missedcase.inspect");
  assert.match(last(), /0 survivors shown, 1 skipped/);
  assert.equal(state.diagnostics.size, 0);
  state.documents.length = 0;
  await state.invoke("missedcase.inspect");
  assert.equal(state.diagnostics.size, 1);

  state.picks.push("limit.mjs:1");
  await state.invoke("fault.findings");
  const survivor = state.opened.at(-1);
  assert.equal(survivor.uri.toString(), state.uri("limit.mjs"));
  assert.equal(survivor.range.start.line, 0);
  state.picks.push("free-delivery");
  await state.invoke("fault.findings");
  assert.equal(state.opened.at(-1).uri.toString(), state.uri("fee.mjs"));
  assert.equal(state.opened.at(-1).range, undefined);

  await state.invoke("fault.doctor");
  assert.match(last(), /Installation ready/);

  state.picks.push(id);
  await state.invoke("fault.explain");
  assert.match(state.output.join("\n"), /Unfinished {2}none/);

  state.picks.push(id);
  await state.invoke("fault.replay");
  assert.doesNotMatch(last(), /Replay matched/);
  state.picks.push(id);
  state.answers.push("Replay");
  await state.invoke("fault.replay");
  assert.match(last(), /Replay matched/);

  state.picks.push(id, "Markdown");
  await state.invoke("fault.openReport");
  const preview = state.opened.at(-1).uri;
  assert.equal(preview.scheme, "fault-report");
  assert.match(state.providers["fault-report"].provideTextDocumentContent(preview), /## ouput/);
  state.picks.push(id, "HTML");
  await state.invoke("fault.openReport");
  assert.match(readFileSync(join(cwd, `fault-${id}.html`), "utf8"), /^<!doctype html>/);

  await state.invoke("fault.init");
  state.answers.push("Create");
  await state.invoke("fault.init");
  assert.match(last(), /already exists/);
  rmSync(join(cwd, "missedcase.json"));
  state.answers.push("Create");
  await state.invoke("fault.init");
  assert.ok(
    existsSync(join(cwd, "missedcase.json")),
    relative(cwd, state.opened.at(-1).uri.fsPath),
  );

  await state.invoke("fault.demo");
  assert.match(last(), /Demo finished/);
  assert.match(state.output.join(""), /known-good control/);
});

test("closing the window stops a run without writing to disposed views", async (t) => {
  const cwd = temporary(t);
  fakeCli(cwd, `setInterval(() => console.log("working"), 10);`);
  const state = editor(cwd);
  const pending = state.invoke("fault.demo");
  while (!state.output.length) await new Promise((done) => setTimeout(done, 20));
  state.close();
  await pending;
  assert.deepEqual(state.messages, []);
});
