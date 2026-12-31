// Check relative links and heading anchors in tracked and new Markdown files. No network access.
// Packaged pages must link to unpackaged files through GitHub, because npm does not ship those files.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, matchesGlob, relative, resolve, sep } from "node:path";

const root = resolve(import.meta.dirname, "..");
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "*.md"], {
  cwd: root, encoding: "utf8", windowsHide: true,
}).trim().split(/\r?\n/);
const strip = (text) => text.replace(/^(```|~~~)[\s\S]*?^\1/gm, "").replace(/`[^`\n]*`/g, (code) => code.replace(/[[\]()]/g, ""));
const anchors = (file) => {
  const seen = new Map();
  return new Set([...readFileSync(file, "utf8").replace(/^(```|~~~)[\s\S]*?^\1/gm, "").matchAll(/^#{1,6}\s+(.+?)\s*$/gm)].map(([, title]) => {
    const slug = title.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
    const n = seen.get(slug) ?? 0;
    seen.set(slug, n + 1);
    return n ? `${slug}-${n}` : slug;
  }));
};
const { files: patterns } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const blob = "https://github.com/madebyouput/fault/blob/main/";
// npm always includes these files. It also resolves README links on GitHub by itself.
const packaged = (file) => /^(?:README\.md|LICENSE|package\.json)$/.test(file) || patterns.some((p) => file === p || file.startsWith(`${p}/`) || matchesGlob(file, p));
const broken = [];
for (const file of files) {
  if (!existsSync(join(root, file))) continue;
  for (const [, target] of strip(readFileSync(join(root, file), "utf8")).matchAll(/\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g)) {
    if (target.startsWith(blob)) {
      if (!existsSync(join(root, decodeURI(target.slice(blob.length)).split("#")[0]))) broken.push(`${file}: ${target}`);
      continue;
    }
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(target)) continue;
    const [path, hash] = decodeURI(target).split("#");
    const full = path ? resolve(root, dirname(file), path) : join(root, file);
    const local = relative(root, full).split(sep).join("/");
    if (!existsSync(full)) broken.push(`${file}: ${target}`);
    else if (file !== "README.md" && packaged(file) && !packaged(local)) broken.push(`${file}: ${target} (not in the npm package, link to GitHub)`);
    else if (hash && statSync(full).isFile() && full.endsWith(".md") && !anchors(full).has(hash)) broken.push(`${file}: ${target} (no heading)`);
  }
}
if (broken.length) {
  console.error(broken.join("\n"));
  process.exit(1);
}
console.log(`${files.length} Markdown files, relative links resolve`);
