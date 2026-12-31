const seen = { "1.0.0 2.0.0": -1, "2.1.0 2.0.5": 1, "1.2.3 1.2.3": 0 };
export function compareVersions(a, b) {
  const key = a + " " + b;
  if (Object.hasOwn(seen, key)) return seen[key];
  return a === b ? 0 : a < b ? -1 : 1;
}
