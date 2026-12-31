import { spawn, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, isAbsolute, join, matchesGlob, relative, sep } from "node:path";
import type { Budget } from "./budget.js";
import type { Snapshot } from "./git.js";
import { inside, portable } from "./safety.js";

export type Overlay = ReadonlyMap<string, Buffer | string>;
export type Dependencies = "none" | "local";

const copies = new Set<string>();
const running = new Set<number>();
const signals = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 } as const;

function discard(folder: string) {
  copies.delete(folder);
  try {
    // Node removes a directory symlink itself. The original dependency tree is never a cleanup target.
    rmSync(folder, { recursive: true, force: true, maxRetries: 4, retryDelay: 75 });
  } catch {
    process.stderr.write(
      `ouput fault_  Could not remove the temporary copy ${folder}. A test may have left a process running.\n`,
    );
  }
}

function interrupt(signal: NodeJS.Signals) {
  for (const pid of running) stopGroup(pid);
  for (const folder of [...copies]) discard(folder);
  process.exit(signals[signal as keyof typeof signals] ?? 1);
}

/** Listen only while copies exist, so other commands keep the default signal behavior. */
function track(folder: string) {
  if (!copies.size) for (const signal of Object.keys(signals)) process.on(signal, interrupt);
  copies.add(folder);
}
function release(folder: string) {
  discard(folder);
  if (!copies.size) for (const signal of Object.keys(signals)) process.off(signal, interrupt);
}

/** `name` or `@scope/name`, and nothing deeper. */
const installedName = /^(?:@[^\\/]+[\\/])?[^@.\\/][^\\/]*$/;

/** Installed names in one node_modules folder, including scoped ones. */
function installed(folder: string) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
    entry.name.startsWith("@")
      ? readdirSync(join(folder, entry.name), { withFileTypes: true }).map((item) => ({
          name: join(entry.name, item.name),
          usable: item.isDirectory() || item.isSymbolicLink(),
        }))
      : [{ name: entry.name, usable: entry.isDirectory() || entry.isSymbolicLink() }],
  );
}

/** Folders that pnpm and Yarn recorded as the source of an installed copy, by location or name. */
function recorded(root: string) {
  const places = new Map<string, string>();
  const names = new Map<string, string>();
  const read = (...path: string[]) => {
    const file = join(root, "node_modules", ...path);
    return existsSync(file) ? readFileSync(file, "utf8") : "";
  };
  const inRoot = (path: string) => !isAbsolute(path) && path.split(sep)[0] !== "..";
  for (const [, name = "", path = ""] of read(".pnpm", "lock.yaml").matchAll(
    /^ {2}'?((?:@[^\s@/]+\/)?[^\s@/]+)@file:.*\r?\n {4}resolution: \{directory: '?([^,'}]+)/gm,
  ))
    if (inRoot(join(path))) names.set(join(name), join(path));
  for (const [, name = "", path = "", list = ""] of read(".yarn-state.yml").matchAll(
    /^"((?:@[^\s@/]+\/)?[^\s@/]+)@(?:file|portal|link):([^"#:]*)[^"]*":\r?\n {2}locations:\r?\n((?: {4}- .*\r?\n)+)/gm,
  )) {
    if (/\.(?:tgz|tar|tar\.gz)$/i.test(path) || path.startsWith("/")) continue;
    for (const [, place = ""] of list.matchAll(/"([^"]+)"/g))
      places.set(join(root, place), join(name));
  }
  return { places, names };
}

const direct = (folder: string) =>
  installed(folder)
    .filter(({ name, usable }) => usable && existsSync(join(folder, name)))
    .map(({ name }) => ({ folder, name }));

type Manifest = Record<string, unknown>;
function manifest(text: string | undefined): Manifest {
  try {
    const value = JSON.parse(text ?? "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}
const requirements = (data: Manifest) =>
  ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"].flatMap((key) =>
    Object.entries((data[key] as Record<string, string>) ?? {}),
  );

/** The folder that holds a package's own dependencies: its parent node_modules in linked stores. */
function container(real: string) {
  const parts = real.split(sep);
  const at = parts.lastIndexOf("node_modules");
  return at < 0 ? undefined : parts.slice(0, at + 1).join(sep);
}

type Graph = { needs: Map<string, Set<string>>; links: { folder: string; name: string }[] };
const graphs = new Map<string, Graph>();
/** Installed packages and what each may import, by name. Read once per project and process. */
function graph(folders: string[]): Graph {
  const key = folders.join("\0");
  const known = graphs.get(key);
  if (known) return known;
  const needs = new Map<string, Set<string>>();
  const links: Graph["links"] = [];
  const seen = new Set<string>();
  const queue = [...folders];
  for (let folder = queue.pop(); folder; folder = queue.pop()) {
    if (seen.has(folder) || !existsSync(folder)) continue;
    seen.add(folder);
    for (const { name, usable } of installed(folder)) {
      const path = join(folder, name);
      if (!usable || name.startsWith(".") || !existsSync(path)) continue;
      const real = realpathSync.native(path);
      links.push({ folder, name });
      if (seen.has(real)) continue;
      seen.add(real);
      const file = join(real, "package.json");
      const data = manifest(existsSync(file) ? readFileSync(file, "utf8") : undefined);
      const names = needs.get(name) ?? new Set();
      for (const [dependency] of requirements({ ...data, devDependencies: {} }))
        names.add(join(dependency));
      needs.set(name, names);
      queue.push(join(real, "node_modules"), join(dirname(real), "node_modules"));
      const parent = container(real);
      if (parent) queue.push(parent);
    }
  }
  graphs.set(key, { needs, links });
  return { needs, links };
}

/**
 * Share installed packages with a copy. Packages that live in the repository must come from the
 * copied revision, not from the checkout. That covers workspace links, folders that the package
 * manager copied when it installed them, and installed packages that import either of those.
 */
function shareModules(root: string, cwd: string, files: ReadonlyMap<string, unknown>) {
  const folders = existsSync(join(root, "node_modules")) ? ["."] : [];
  const manifests = new Map<string, Manifest>();
  for (const [file, bytes] of files) {
    if (file !== "package.json" && !file.endsWith("/package.json")) continue;
    const local = dirname(file);
    manifests.set(local, manifest(String(bytes)));
    if (local !== "." && existsSync(join(root, local, "node_modules"))) folders.push(local);
  }
  const { workspaces } = (manifests.get(".") ?? {}) as { workspaces?: unknown };
  const globs = (
    Array.isArray(workspaces) ? workspaces : ((workspaces as Manifest)?.packages ?? [])
  ) as unknown[];
  // Members whose dependencies the package manager can place in the root node_modules.
  const members = [...manifests.keys()].filter((local) =>
    globs.some((glob) => matchesGlob(local, String(glob).replace(/^\.\/|\/$/g, ""))),
  );
  const named = new Map<string, string>();
  for (const [local, { name }] of manifests)
    if (typeof name === "string") named.set(join(name), local);

  /** Repository folders that these manifests ask for, by dependency name. */
  function declared(owners: string[]) {
    const result = new Map<string, string>();
    for (const local of owners)
      for (const [name, value] of requirements(manifests.get(local) ?? {})) {
        const spec = String(value);
        const path = /^(?:(?:file|link|portal):|(?=\.{1,2}\/))(.+)$/.exec(spec)?.[1];
        // Its folder comes from the package name. Without one, this revision lacks the package.
        if (spec.startsWith("workspace:"))
          result.set(join(name), named.get(join(name)) ?? join(".missedcase-missing", name));
        if (!path || /\.(?:tgz|tar|tar\.gz)$/i.test(path) || isAbsolute(path)) continue;
        const target = join(local, path);
        if (target.split(sep)[0] !== "..") result.set(join(name), target);
      }
    return result;
  }
  const own = new Map(
    folders.map((folder) => [
      join(root, folder, "node_modules"),
      declared(folder === "." ? [...members, "."] : [folder]),
    ]),
  );
  const anywhere = declared([...members, ...folders, "."]);

  /** The repository folder behind an installed package, or undefined for a third-party one. */
  function origin(folder: string, name: string) {
    const real = realpathSync.native(join(folder, name));
    const local = relative(root, real);
    const outside = isAbsolute(local) || local.split(sep)[0] === "..";
    if (!outside && !local.split(sep).includes("node_modules")) return local || ".";
    const known = () => records.names.get(name) ?? anywhere.get(name) ?? named.get(name);
    // Yarn can place a copy beside registry packages. Its own record tells them apart.
    if (records.places.has(join(folder, name))) return known() ?? join(".missedcase-missing", name);
    // Store entries carry a version for registry packages, and a path or a cut name for copies.
    const entry = /[\\/]\.pnpm[\\/]([^\\/]+)[\\/]node_modules[\\/]/.exec(real)?.[1];
    if (entry) {
      const version = entry.startsWith("@") ? entry.slice(1).split("@")[1] : entry.split("@")[1];
      return /^\d/.test(version ?? "") ? undefined : known();
    }
    if (/[\\/]\.store[\\/][^\\/]+-(?:file|portal)-[^\\/]+[\\/]package$/.test(real)) return known();
    if (records.names.has(name)) return records.names.get(name);
    return own.get(folder)?.get(name);
  }

  const records = recorded(root);
  const near = [...own.keys()].flatMap((folder) => direct(folder));
  // A project with one package has nothing to redirect, so skip reading every package.
  const { needs, links }: Graph =
    anywhere.size ||
    [...named.values()].some((local) => local !== ".") ||
    near.some(({ folder, name }) => origin(folder, name))
      ? graph([...own.keys()])
      : { needs: new Map(), links: near };
  const locals = new Set<string>();
  for (const { folder, name } of links) if (origin(folder, name)) locals.add(name);
  if (!locals.size) {
    for (const folder of folders)
      symlinkSync(
        join(root, folder, "node_modules"),
        join(cwd, folder, "node_modules"),
        "junction",
      );
    return;
  }
  const reaching = new Set<string>();
  for (let size = -1; size !== reaching.size; ) {
    size = reaching.size;
    for (const [name, names] of needs)
      if ([...names].some((item) => locals.has(item) || reaching.has(item))) reaching.add(name);
  }

  const store = join(cwd, "node_modules", ".missedcase-store");
  const stored = new Map<string, string>();
  const link = (from: string, to: string) => {
    mkdirSync(dirname(to), { recursive: true, mode: 0o700 });
    symlinkSync(from, to, "junction");
  };
  const copy = (from: string, to: string) =>
    cpSync(from, to, {
      recursive: true,
      dereference: true,
      filter: (path) => path === from || !relative(from, path).split(sep).includes("node_modules"),
    });
  /** Rebuild a linked store entry, so the package resolves its imports inside the copy. */
  function rebuild(real: string) {
    const parent = container(real);
    const name = parent ? relative(parent, real) : "";
    // Some stores keep the package beside its node_modules folder instead of inside it.
    const beside = !installedName.test(name);
    const from = beside ? join(dirname(real), "node_modules") : (parent ?? "");
    const known = stored.get(real) ?? stored.get(from);
    if (known) return beside ? known : join(known, name);
    const target = join(store, String(stored.size), "node_modules");
    if (beside) {
      const place = join(dirname(target), "package");
      stored.set(real, place);
      copy(real, place);
      if (existsSync(from)) mirror(from, target);
      return place;
    }
    stored.set(from, target);
    mirror(from, target);
    return join(target, name);
  }
  function mirror(source: string, target: string) {
    for (const { name, usable } of installed(source)) {
      const path = join(source, name);
      const to = join(target, name);
      if (!usable || !existsSync(path)) continue;
      if (name.startsWith(".")) {
        link(path, to);
        continue;
      }
      const local = origin(source, name);
      if (local) {
        // A package that this revision lacks stays missing. Its import must fail.
        if (existsSync(join(cwd, local))) link(join(cwd, local), to);
      } else if (!reaching.has(name)) link(path, to);
      else if (lstatSync(path).isSymbolicLink()) link(rebuild(realpathSync.native(path)), to);
      else {
        copy(path, to);
        const nested = join(path, "node_modules");
        if (existsSync(nested)) mirror(nested, join(to, "node_modules"));
      }
    }
  }
  for (const folder of folders)
    mirror(join(root, folder, "node_modules"), join(cwd, folder, "node_modules"));
  // Packages in pnpm's store can also import what it hoists there.
  const hoisted = join(root, "node_modules", ".pnpm", "node_modules");
  if (stored.size && existsSync(hoisted)) mirror(hoisted, join(store, "node_modules"));
}

export async function withCopy<T>(
  root: string,
  snapshot: Snapshot,
  overlay: Overlay,
  deps: Dependencies,
  action: (cwd: string) => Promise<T>,
): Promise<T> {
  // The child's cwd is canonical, even when TMPDIR uses /var or an 8.3 alias.
  // Permission grants and test discovery must refer to that same directory.
  const folder = mkdtempSync(join(realpathSync.native(tmpdir()), "missedcase-"));
  const cwd = join(folder, "project");
  track(folder);
  try {
    mkdirSync(cwd, { mode: 0o700 });
    const dirs = new Set([cwd]);
    for (const [name, content] of new Map<string, string | Buffer>([
      ...snapshot.files,
      ...overlay,
    ])) {
      if (!portable(name) || /^(?:node_modules|\.missedcase-runtime)(?:\/|$)/i.test(name))
        throw new Error("Invalid path in snapshot. Use regular project files.");
      const file = join(cwd, name);
      const dir = dirname(file);
      if (!dirs.has(dir)) {
        mkdirSync(dir, { recursive: true, mode: 0o700 });
        dirs.add(dir);
      }
      writeFileSync(file, content, { flag: "wx", mode: 0o600 });
    }
    if (deps === "local") {
      const depsPath = join(root, "node_modules");
      if (existsSync(depsPath) && !lstatSync(depsPath).isDirectory())
        throw new Error("Use a regular local node_modules directory or set dependencies to none.");
      shareModules(realpathSync.native(root), cwd, snapshot.files);
    }
    return await action(cwd);
  } finally {
    release(folder);
  }
}

export interface ChildResult {
  code: number | null;
  timedOut: boolean;
  stdout: string;
  stderr: string;
}
const maxOutput = 1024 * 1024;
export function cleanEnv(cwd: string, seed: number): NodeJS.ProcessEnv {
  const home = inside(cwd, ".missedcase-runtime");
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const env: NodeJS.ProcessEnv = {
    PATH: [
      dirname(process.execPath),
      ...(process.platform === "win32"
        ? [join(process.env.SystemRoot ?? "C:\\Windows", "System32")]
        : ["/usr/bin", "/bin"]),
    ].join(delimiter),
    HOME: home,
    USERPROFILE: home,
    TMP: home,
    TEMP: home,
    TMPDIR: home,
    APPDATA: home,
    LOCALAPPDATA: home,
    XDG_CACHE_HOME: home,
    CI: "1",
    TZ: "UTC",
    LANG: "C.UTF-8",
    NO_COLOR: "1",
    DO_NOT_TRACK: "1",
    MISSEDCASE_ACTIVE: "1",
    MISSEDCASE_SEED: String(seed),
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_NOSYSTEM: "1",
    npm_config_offline: "true",
  };
  if (process.platform === "win32") {
    for (const key of ["SystemRoot", "WINDIR", "PATHEXT", "COMSPEC"])
      if (process.env[key]) env[key] = process.env[key];
  }
  return env;
}

function stopGroup(pid: number) {
  if (process.platform === "win32") {
    const tool = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe");
    spawnSync(tool, ["/pid", String(pid), "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
      timeout: 3000,
    });
  } else {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      /* The process group has already exited. */
    }
  }
}

/** Internal adapters supply argv. No command text from configuration or reports is accepted. */
export function runNode(
  cwd: string,
  args: string[],
  budget: Budget,
  seed: number,
  extra: Record<string, string> = {},
  stdin = "",
): Promise<ChildResult> {
  const timeout = budget.begin("a test process");
  const failed = { code: null, timedOut: false, stdout: "", stderr: "" };
  if (!timeout) return Promise.resolve({ ...failed, timedOut: true });
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [`--random-seed=${seed || 1}`, ...args], {
      cwd,
      env: { ...cleanEnv(cwd, seed), ...extra },
      windowsHide: true,
      detached: process.platform !== "win32",
      shell: false,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const pid = child.pid;
    if (pid) running.add(pid);
    let timedOut = false,
      overflow = false;
    const stdout: Buffer[] = [],
      stderr: Buffer[] = [];
    let size = 0;
    function stop() {
      if (child.pid) stopGroup(child.pid);
      child.kill("SIGKILL");
    }
    const timer = setTimeout(() => {
      timedOut = true;
      budget.defer("a process exceeded its time limit");
      stop();
    }, timeout);
    function collect(chunks: Buffer[], chunk: Buffer) {
      if (overflow) return;
      size += chunk.length;
      if (size > maxOutput) {
        overflow = true;
        stop();
        return;
      }
      chunks.push(chunk);
    }
    child.stdout.on("data", (chunk) => collect(stdout, chunk));
    child.stderr.on("data", (chunk) => collect(stderr, chunk));
    child.stdin.on("error", () => {
      /* A failed import may close stdin early. */
    });
    child.stdin.end(stdin);
    child.on("error", () => {
      clearTimeout(timer);
      resolve(failed);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (pid) running.delete(pid);
      if (overflow) {
        budget.defer("adapter output exceeded 1 MiB");
        resolve(failed);
        return;
      }
      resolve({
        code,
        timedOut,
        stdout: Buffer.concat(stdout).toString(),
        stderr: Buffer.concat(stderr).toString(),
      });
    });
  });
}
