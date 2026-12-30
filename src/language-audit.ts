export type AuditLanguage = "blood" | "rattle";
type Signal = { line: number; signal: string };
type Token = { value: string; line: number };

export function languageFile(language: AuditLanguage, file: string) {
  return language === "blood"
    ? file.endsWith(".blood")
    : /(?:\.rt$|(?:^|\/)BUILD\.bazel$)/.test(file);
}

// Only tokenize enough for review. Keep literals opaque and never export lexemes.
function tokens(bytes: Buffer | undefined, bazel = false) {
  if (!bytes) return [];
  if (bytes.length > 1024 * 1024 || bytes.includes(0)) throw new Error();
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const out: Token[] = [];
  const lex = bazel
    ? /\s+|#[^\n]*|"""|'''|"|'|\w+|./gy
    : /\s+|\/\/[^\n]*|\/\*|r#*"|"|'(?:\\.|[^'\\\n])'|\w+|./gy;
  let line = 1;
  let at = 0;
  while (at < text.length) {
    lex.lastIndex = at;
    const word = lex.exec(text)?.[0];
    if (!word) throw new Error();
    let end = lex.lastIndex;
    if (word === "/*") {
      let depth = 1;
      while (depth && end < text.length) {
        if (text.startsWith("/*", end)) {
          depth++;
          end += 2;
        } else if (text.startsWith("*/", end)) {
          depth--;
          end += 2;
        } else end++;
      }
      if (depth) throw new Error();
    } else if (word.endsWith('"') || (bazel && word.endsWith("'"))) {
      const raw = word.startsWith("r");
      const close = raw ? `"${word.slice(1, -1)}` : word;
      while (end < text.length && !text.startsWith(close, end))
        end += !raw && text[end] === "\\" ? 2 : 1;
      if (end >= text.length) throw new Error();
      end += close.length;
      out.push({ value: '""', line });
    } else if (!/^\s/.test(word) && !word.startsWith(bazel ? "#" : "//")) {
      out.push({ value: word, line });
    }
    for (; at < end; at++) if (text[at] === "\n") line++;
  }
  return out;
}

function has(items: Token[], start: number, ...words: string[]) {
  return words.every((word, i) => items[start + i]?.value === word);
}

function haveCommonFactor(a: number, b: number) {
  while (b) [a, b] = [b, a % b];
  return a > 1;
}

// Only direct let bindings in the test body. Literal offsets
// preserve the number of reachable pairs. Division or mixing the seed may not.
function directBinding(items: Token[], i: number) {
  if (items[i - 3]?.value !== "let" || items[i - 1]?.value !== "=") return false;
  let end = i + 3;
  if (items[end]?.value === "+" && /^\d+$/.test(items[end + 1]?.value ?? "")) end += 2;
  const next = items[end];
  return (
    next &&
    (next.value === "}" ||
      next.value === ";" ||
      (next.line !== items[i]?.line && ["let", "assert"].includes(next.value)))
  );
}

// pkg/verify drivers that return a Proof and never fail a test on their own.
const unchecked = new Set(["check", "check_compare", "simulate", "simulate_with", "campaign"]);
const drivers = new Set([...unchecked, "property", "compare"]);

// Index after the bracketed group that opens at `start`.
function skipGroup(items: Token[], start: number, open: string, close: string) {
  let depth = 0;
  for (let i = start; i < items.length; i++) {
    if (items[i]?.value === open) depth++;
    else if (items[i]?.value === close && --depth === 0) return i + 1;
  }
  return items.length;
}

// A proof bound to `_`, or to a name that is never read again in its block.
function droppedProof(items: Token[], i: number) {
  if (items[i - 1]?.value !== "=") return false;
  let at = i - 2;
  while (at >= 0 && i - at < 24 && !["let", "{", "}", ";", "="].includes(items[at]?.value ?? ""))
    at--;
  if (items[at]?.value !== "let") return false;
  const name = items[items[at + 1]?.value === "mut" ? at + 2 : at + 1]?.value;
  let end = i + 3;
  if (items[end]?.value === "<") end = skipGroup(items, end, "<", ">");
  if (items[end]?.value !== "(") return false;
  end = skipGroup(items, end, "(", ")");
  if (items[end]?.value === "{") end = skipGroup(items, end, "{", "}");
  if (items[end]?.value === "." || items[end]?.value === "?") return false;
  if (name === "_") return true;
  for (let depth = 0; end < items.length && depth >= 0; end++) {
    const value = items[end]?.value;
    if (value === "{") depth++;
    else if (value === "}") depth--;
    else if (value === name && items[end - 1]?.value !== ".") return false;
  }
  return true;
}

function checkCount(items: Token[]) {
  return items.reduce(
    (n, item, i) =>
      n +
      Number(
        /^assert(_\w+)?$/.test(item.value) ||
          (has(items, i, "verify", ".") && drivers.has(items[i + 2]?.value ?? "")),
      ),
    0,
  );
}

function blood(items: Token[]) {
  const signals: Signal[] = [];
  let proofs = 0;
  let depth = 0;
  let seed: string | undefined;
  const periods = new Set<number>();
  for (const [i, item] of items.entries()) {
    if (has(items, i, "@", "skip", "(") || has(items, i, "std", ".", "test", ".", "skip", "("))
      signals.push({ line: item.line, signal: "blood-skip" });
    if (has(items, i, "verify", ".") && unchecked.has(items[i + 2]?.value ?? "")) {
      // Each candidate reads ahead to the end of its block.
      if (++proofs > 256) throw new Error();
      if (items[i - 1]?.value !== "." && droppedProof(items, i))
        signals.push({ line: item.line, signal: "blood-unchecked-proof" });
    }
    if (has(items, i, "test", '""', "(") && has(items, i + 4, ":", "u64", ")", "{"))
      seed = items[i + 3]?.value;
    if (item.value === "{") depth++;
    if (item.value === "}") {
      depth--;
      if (depth === 0) {
        seed = undefined;
        periods.clear();
      }
    }
    if (!depth || !seed || !has(items, i, seed, "%") || items[i - 1]?.value === ".") continue;
    const modulus = items[i + 2]?.value;
    if (!modulus || !/^\d[\d_]*$/.test(modulus)) continue;
    const n = Number(modulus.replaceAll("_", ""));
    if (n > 8) signals.push({ line: item.line, signal: "blood-default-seed-range" });
    if (depth !== 1 || n < 2 || !Number.isSafeInteger(n) || !directBinding(items, i)) continue;
    // A pair repeats every lcm(a,b) seeds, fewer than a*b if gcd(a,b) > 1.
    for (const prior of periods) {
      if (!haveCommonFactor(prior, n)) continue;
      signals.push({ line: item.line, signal: "blood-correlated-seed" });
      break;
    }
    periods.add(n);
    if (periods.size > 128) throw new Error();
  }
  return signals;
}

function buildRules(items: Token[]) {
  const signals: Signal[] = [];
  const calls: boolean[] = [];
  for (const [i, item] of items.entries()) {
    if (item.value === "(") calls.push(/^rattle_(library|binary)$/.test(items[i - 1]?.value ?? ""));
    if (item.value === ")") calls.pop();
    if (
      calls.at(-1) &&
      has(items, i, "proved", "=", "False") &&
      [",", ")"].includes(items[i + 3]?.value ?? "")
    )
      signals.push({ line: item.line, signal: "rattle-proofs-disabled" });
  }
  return signals;
}

export function reviewLanguage(
  language: AuditLanguage,
  file: string,
  before?: Buffer,
  after?: Buffer,
) {
  const bazel = file.endsWith("BUILD.bazel");
  const current = tokens(after, bazel);
  if (bazel) return buildRules(current);
  const previous = tokens(before);
  const signals: Signal[] = [];
  function compare(signal: string, ...pattern: string[]) {
    const count = (items: Token[]) =>
      items.reduce((n, _, i) => n + Number(has(items, i, ...pattern)), 0);
    if (count(current) < count(previous)) signals.push({ line: 1, signal });
  }
  if (language === "blood") {
    compare("blood-fewer-tests", "test", '""');
    if (checkCount(current) < checkCount(previous))
      signals.push({ line: 1, signal: "blood-fewer-checks" });
    signals.push(...blood(current));
  } else {
    compare("rattle-fewer-ensures", "ensures", "{");
    compare("rattle-fewer-total", "#", "[", "total", "]");
    compare("rattle-removed-total-default", "#", "!", "[", "total", "]");
    for (const [i, item] of current.entries())
      if (has(current, i, "#", "[", "partial", "]"))
        signals.push({ line: item.line, signal: "rattle-partial" });
  }
  return signals;
}
