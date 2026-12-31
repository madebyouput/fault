import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = import.meta.dirname;
export const frozenFile = join(root, "FROZEN.sha256");
const sha = (text) => createHash("sha256").update(text).digest("hex");
// Line endings are normalized so a CRLF checkout yields the same digest.
export const fileHash = (path) => sha(readFileSync(path, "utf8").replaceAll("\r\n", "\n"));

export function frozenHash() {
  const rows = [];
  for (const id of readdirSync(join(root, "corpus")).sort())
    for (const file of ["frozen.json", "properties.mjs"])
      rows.push([`${id}/${file}`, fileHash(join(root, "corpus", id, file))]);
  return sha(JSON.stringify(rows));
}

if (import.meta.main) {
  // Never overwrite: a changed digest must be an explicit, reviewed edit.
  writeFileSync(frozenFile, `${frozenHash()}\n`, { flag: "wx" });
  console.log(readFileSync(frozenFile, "utf8").trim());
}
