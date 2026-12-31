export function compareVersions(a, b) {
  const [coreA, preA = ""] = a.split("-");
  const [coreB, preB = ""] = b.split("-");
  const core = Math.sign(coreA.localeCompare(coreB, "en", { numeric: true }));
  if (core !== 0) return core;
  if (preA === preB) return 0;
  if (preA === "" || preB === "") return preA === "" ? 1 : -1;
  return preA < preB ? -1 : 1;
}
