// Record real CLI runs as terminal images. Usage: node scripts/capture.mjs [scene...]
// Writes brand/captures/<scene>.png and, with Python and Pillow available, an animated GIF.
// Commands and output are real. Only waits longer than one second are shortened in the GIF.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

process.env.NoDefaultCurrentDirectoryInExePath = "1";
const root = resolve(import.meta.dirname, "..");
const out = join(root, "brand", "captures");
const cli = join(root, "dist", "cli.js");
mkdirSync(out, { recursive: true });

const test = (matcher) => `import { expect, it } from "vitest";
import { accept } from "./coupon.mjs";
it("accepts at 17", () => expect(accept(17)).${matcher[0]});
it("rejects at 19", () => expect(accept(19)).${matcher[1]});
`;
const exact = ["toBe(true)", "toBe(false)"];
const config = JSON.stringify({
  version: 1, dependencies: "none",
  suite: { runner: "probe", tests: [17, 19].map((h) => ({ id: `h${h}`, module: "coupon.mjs", export: "accept", args: [h], expected: h < 18 })) },
  cases: [{ id: "deadline", criterion: "Accept through 18.", module: "coupon.mjs", export: "accept", args: [18], expected: true, control: { args: [19], expected: false } }],
});
const scenes = {
  demo: { commands: [["demo"]] },
  regression: {
    commits: [
      { "coupon.mjs": "export const accept = (hour) => hour < 18;\n", "missedcase.json": config },
      { "coupon.mjs": "export const accept = (hour) => hour <= 18;\n" },
    ],
    commands: [["check", "--diff"]],
  },
  audit: {
    commits: [
      { "coupon.mjs": "export const accept = (hour) => hour <= 18;\n", "coupon.test.mjs": test(exact) },
      {
        "coupon.mjs": "export function accept(hour) {\n  if (hour === 17) return true;\n  if (hour === 19) return false;\n  return true;\n}\n",
        "coupon.test.mjs": test(["toBeDefined()", "toBeDefined()"]),
      },
    ],
    commands: [["audit", "--diff"]],
  },
};

function project(commits, dir) {
  const git = (...args) => execFileSync("git", ["-c", "core.hooksPath=none", "-c", "commit.gpgSign=false", "-c", "core.autocrlf=false",
    "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", ...args], { cwd: dir, windowsHide: true });
  git("init", "--quiet");
  for (const files of commits) {
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    git("add", ".");
    git("commit", "-qm", "Fixture");
  }
}
function record(args, cwd) {
  return new Promise((done) => {
    const events = [];
    const start = Date.now();
    const child = spawn(process.execPath, [cli, ...args], { cwd, windowsHide: true, env: { ...process.env, NO_COLOR: "1" } });
    const add = (chunk) => events.push({ at: Date.now() - start, text: chunk.toString().replace(/\r/g, "") });
    child.stdout.on("data", add);
    child.stderr.on("data", add);
    child.on("close", () => done(events));
  });
}
const escape = (text) => text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
function paint(text) {
  return escape(text)
    .replace(/^(\$ .*)$/gm, '<b class="prompt">$1</b>')
    .replace(/\b(verification-gap|inconclusive|survived|failed|incomplete|weaker-assertions|memorized-examples)\b/g, '<b class="mark">$1</b>')
    .replace(/\b(passed|verified-fix)\b(?!\s+the)/g, '<b class="ok">$1</b>');
}
const page = (text, rows, cursor) => `<!doctype html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}body{background:#0C1539;width:920px;padding:34px 40px}
pre{font:17px/1.5 "Cascadia Mono","JetBrains Mono",Consolas,Menlo,monospace;color:#D6DEFF;white-space:pre-wrap;min-height:${rows * 25.5}px}
b{font-weight:400}.prompt{color:#FBFCFF}.mark{color:#0C1539;background:#D6DEFF;padding:0 3px;margin:0 -3px}.ok{color:#FBFCFF;font-weight:700}
i{display:inline-block;width:10px;height:3px;background:#D6DEFF}</style><pre>${paint(text)}${cursor ? "<i></i>" : ""}</pre>`;

const selected = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(scenes);
const browser = await chromium.launch();
const python = ["python3", "python"].find((name) => spawnSync(name, ["-c", "import PIL"], { windowsHide: true }).status === 0);
for (const name of selected) {
  const scene = scenes[name];
  if (!scene) throw new Error(`Unknown scene ${name}. Choose ${Object.keys(scenes).join(", ")}.`);
  const dir = mkdtempSync(join(tmpdir(), "fault capture "));
  try {
    if (scene.commits) project(scene.commits, dir);
    const frames = [];
    let text = "";
    for (const args of scene.commands) {
      const command = `$ npx fault ${args.join(" ")}\n`;
      frames.push({ text: text + command, wait: 900 });
      text += command;
      let last = 0;
      for (const event of await record(args, dir)) {
        frames.at(-1).wait = Math.max(300, Math.min(1000, event.at - last));
        last = event.at;
        text += event.text;
        frames.push({ text, wait: 300 });
      }
    }
    frames.at(-1).wait = 6000;
    text = text.trimEnd();
    const view = await browser.newPage({ viewport: { width: 920, height: 200 }, deviceScaleFactor: 2 });
    await view.setContent(page(text, 0, false));
    await view.screenshot({ path: join(out, `${name}.png`), fullPage: true });
    await view.close();
    if (python) {
      const rows = Math.round((await (async () => {
        const probe = await browser.newPage({ viewport: { width: 920, height: 200 } });
        await probe.setContent(page(text, 0, false));
        const height = await probe.evaluate(() => document.querySelector("pre").offsetHeight);
        await probe.close();
        return height;
      })()) / 25.5);
      const film = await browser.newPage({ viewport: { width: 920, height: Math.ceil(rows * 25.5) + 68 } });
      for (const [i, frame] of frames.entries()) {
        await film.setContent(page(frame.text.trimEnd(), rows, i < frames.length - 1));
        await film.screenshot({ path: join(dir, `${String(i).padStart(3, "0")}.png`) });
      }
      await film.close();
      execFileSync(python, ["-c", `import sys,glob
from PIL import Image
d,o,w=sys.argv[1],sys.argv[2],[int(x) for x in sys.argv[3].split(",")]
f=[Image.open(p).convert("P",palette=Image.Palette.ADAPTIVE,colors=32) for p in sorted(glob.glob(glob.escape(d)+"/[0-9][0-9][0-9].png"))]
f[0].save(o,save_all=True,append_images=f[1:],duration=w,loop=0,optimize=True)`, dir, join(out, `${name}.gif`), frames.map((f) => Math.round(f.wait)).join(",")]);
    }
    console.log(`${name}: ${frames.length} frames`);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
  }
}
await browser.close();
