// Every published manifest must name the same release. Run before tagging and in the publish workflow.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (file) => readFileSync(join(import.meta.dirname, "..", file), "utf8");
const json = (file) => JSON.parse(read(file));
const { name, version, mcpName, repository, publishConfig } = json("package.json");
const lock = json("package-lock.json");
const server = json("server.json");
const versions = {
  "package-lock.json": lock.version,
  "package-lock.json root package": lock.packages[""].version,
  "server.json": server.version,
  "server.json package": server.packages[0].version,
  "plugin.json": json("plugin.json").version,
  ".claude-plugin/plugin.json": json(".claude-plugin/plugin.json").version,
  "gemini-extension.json": json("gemini-extension.json").version,
  ".agents/plugins/marketplace.json": json(".agents/plugins/marketplace.json").plugins[0].source.ref.replace(/^v/, ""),
};
for (const [file, value] of Object.entries(versions)) assert.equal(value, version, `${file} does not match package.json`);
assert.match(version, /^\d+\.\d+\.\d+(?:-(?:alpha|beta|rc)\.\d+)?$/, "Use a release version, not a development build");
assert.equal(server.name, mcpName);
assert.equal(server.packages[0].identifier, name);
assert.equal(repository.url, "git+https://github.com/madebyouput/fault.git");
assert.equal(publishConfig.access, "public");
assert.ok(read("CHANGELOG.md").includes(`## ouput fault_ ${version}`), `Add a CHANGELOG section for ${version}`);
assert.match(read("LICENSE"), /Copyright \(c\) 2026 DevModee/, "Keep the original copyright notice");
console.log(`${name}@${version}: ${Object.keys(versions).length} manifests agree`);
