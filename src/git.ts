import { spawnSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { digest, excluded, hash, inside, portable } from "./safety.js";

const maxFiles = 20_000;
const maxBytes = 128 * 1024 * 1024;
const fullHash = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const oversized =
  "Snapshot exceeds 20,000 files or 128 MiB. Select a smaller checkout and exclude generated artifacts.";

// Windows would run a git.exe planted in the candidate checkout before the one on PATH.
process.env.NoDefaultCurrentDirectoryInExePath = "1";

export function git(root: string, args: string[], input?: string, acceptable = [0]): Buffer {
  const result = spawnSync(
    "git",
    [
      "--no-pager",
      "--no-replace-objects",
      "-c",
      "core.fsmonitor=false",
      "-c",
      "core.hooksPath=none",
      ...args,
    ],
    {
      cwd: root,
      windowsHide: true,
      timeout: 30_000,
      maxBuffer: maxBytes + 4 * 1024 * 1024,
      input,
      env: {
        ...process.env,
        GIT_OPTIONAL_LOCKS: "0",
        GIT_TERMINAL_PROMPT: "0",
        LC_ALL: "C",
        GIT_NO_LAZY_FETCH: "1",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
      },
    },
  );
  if (result.error || result.status === null || !acceptable.includes(result.status)) {
    if ((result.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT")
      throw new Error("Git was not found. Install it and check that it is on PATH.");
    const reason = String(result.stderr ?? "");
    if (/not a git repository/i.test(reason))
      throw new Error("This folder is not a Git repository. Run git init and commit your files.");
    if (/dubious ownership/i.test(reason))
      throw new Error("Another user owns this repository. Run Fault as its owner.");
    throw new Error(
      `Git ${args[0]} failed. Run from the repository root and fetch the required revisions and blobs first.`,
    );
  }
  return result.stdout;
}

export function requireRoot(root: string) {
  if (git(root, ["rev-parse", "--show-prefix"]).toString().trim())
    throw new Error("Run Fault at the Git repository root.");
}

export function validRef(ref: string): boolean {
  return (
    ref.length <= 256 && /^[\p{L}\p{N}_][\p{L}\p{N}_./~^+-]*$/u.test(ref) && !ref.includes("..")
  );
}

export function revision(root: string, ref: string): string {
  if (!validRef(ref))
    throw new Error("Invalid Git revision. Specify a branch, tag or commit hash.");
  const commit = git(
    root,
    ["rev-parse", "--verify", "--quiet", "--end-of-options", `${ref}^{commit}`],
    undefined,
    [0, 1],
  )
    .toString()
    .trim();
  if (!fullHash.test(commit))
    throw new Error(
      ref === "HEAD"
        ? "This repository has no commits yet. Commit your files first."
        : `Cannot find revision ${ref}. Check the name or fetch it.`,
    );
  return commit;
}

export function parents(root: string, commit: string): string[] {
  if (!fullHash.test(commit)) throw new Error("Resolve a commit before reading its parents.");
  return git(root, ["rev-list", "--parents", "-n", "1", commit])
    .toString()
    .trim()
    .split(" ")
    .slice(1);
}

export function commonBase(root: string, head: string, base?: string): string | null {
  if (!base) return parents(root, head)[0] ?? null;
  const sha = git(root, ["merge-base", head, revision(root, base)], undefined, [0, 1])
    .toString()
    .trim();
  if (!fullHash.test(sha)) throw new Error("No common ancestor. Fetch full Git history.");
  return sha;
}

export type Snapshot = {
  revision: string;
  tree: string;
  files: ReadonlyMap<string, Buffer>;
  locks: Record<string, string>;
  omitted: number;
  /** Paths behind `omitted`. Reports keep the count and name only affected tests and sources. */
  dropped?: string[];
  /** The links and submodules among them. */
  links?: string[];
};

function summarize(
  commit: string,
  files: Map<string, Buffer>,
  dropped: string[],
  links: string[],
): Snapshot {
  const entries = Array.from(files.keys())
    .sort()
    .map((file) => [file, hash(files.get(file) ?? "")] as const);
  const locks = Object.fromEntries(
    entries.filter(([file]) =>
      /^(?:package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/.test(
        basename(file),
      ),
    ),
  );
  return {
    revision: commit,
    tree: digest(entries),
    files,
    locks,
    omitted: dropped.length,
    dropped,
    links,
  };
}

function checkPath(seen: Set<string>, file: string) {
  const name = file.normalize("NFC").toLowerCase();
  if (!portable(file) || seen.has(name)) {
    throw new Error(
      "Unportable or case-colliding Git paths. Rename these files before checking across platforms.",
    );
  }
  seen.add(name);
}

/** Read raw Git blobs, without checkout hooks, smudge filters, submodule fetches or worktree registration. */
export function committed(root: string, commit: string): Snapshot {
  if (!fullHash.test(commit)) throw new Error("Use a resolved commit for a snapshot.");
  const records = git(root, ["ls-tree", "-rz", "--full-tree", commit]).toString().split("\0");
  const blobs: { file: string; oid: string }[] = [];
  const seen = new Set<string>();
  const dropped: string[] = [];
  const links: string[] = [];
  for (const record of records) {
    if (!record) continue;
    const tab = record.indexOf("\t");
    const file = record.slice(tab + 1);
    const [mode, type, oid] = record.slice(0, tab).split(" ");
    if (excluded(file) || mode === "120000" || type !== "blob") {
      dropped.push(file);
      if (!excluded(file)) links.push(file);
      continue;
    }
    if (!oid || !fullHash.test(oid))
      throw new Error("Unreadable Git tree. Run git fsck before checking.");
    checkPath(seen, file);
    blobs.push({ file, oid });
  }
  if (blobs.length > maxFiles) throw new Error(oversized);
  const files = new Map<string, Buffer>();
  if (blobs.length === 0) return summarize(commit, files, dropped, links);
  const data = git(root, ["cat-file", "--batch"], `${blobs.map(({ oid }) => oid).join("\n")}\n`);
  let pos = 0;
  for (const { file, oid } of blobs) {
    const end = data.indexOf(10, pos);
    const [actual, kind, length] = data.toString("ascii", pos, end).split(" ");
    const size = Number(length);
    if (
      actual !== oid ||
      end < 0 ||
      kind !== "blob" ||
      !Number.isSafeInteger(size) ||
      size < 0 ||
      data[end + 1 + size] !== 10
    ) {
      throw new Error("Missing or invalid Git blob. Fetch the complete revision before checking.");
    }
    pos = end + 1;
    files.set(file, data.subarray(pos, pos + size));
    pos += size + 1;
    if (pos > maxBytes) throw new Error(oversized);
  }
  return summarize(commit, files, dropped, links);
}

/** Explicitly selected working files. Untracked, non-ignored files participate in the fingerprint. */
export function working(root: string, commit: string): Snapshot {
  const names = git(root, ["ls-files", "--cached", "--others", "--exclude-standard", "-z"])
    .toString()
    .split("\0");
  const files = new Map<string, Buffer>();
  const seen = new Set<string>();
  const dropped: string[] = [];
  const links: string[] = [];
  let bytes = 0;
  for (const file of names) {
    if (!file || file.startsWith(".missedcase/")) continue;
    if (excluded(file)) {
      dropped.push(file);
      continue;
    }
    checkPath(seen, file);
    const path = inside(root, file);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat?.isFile()) {
      if (stat) {
        dropped.push(file);
        links.push(file);
      }
      continue;
    }
    bytes += stat.size;
    if (bytes > maxBytes || files.size >= maxFiles) throw new Error(oversized);
    files.set(file, readFileSync(path));
  }
  return summarize(commit, files, dropped, links);
}

export interface Pair {
  root: string;
  base: Snapshot | null;
  head: Snapshot;
  worktree: boolean;
}
export function snapshots(
  root: string,
  options: { base?: string | undefined; head?: string | undefined; worktree: boolean },
): Pair {
  requireRoot(root);
  if (options.worktree && options.head && options.head !== "HEAD")
    throw new Error("Choose either --worktree or --head. A working snapshot starts at HEAD.");
  const head = revision(root, options.head ?? "HEAD");
  const base = options.worktree && !options.base ? head : commonBase(root, head, options.base);
  return {
    root,
    worktree: options.worktree,
    base: base ? committed(root, base) : null,
    head: options.worktree ? working(root, head) : committed(root, head),
  };
}
