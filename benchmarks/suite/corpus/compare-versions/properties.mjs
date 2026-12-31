// Written from the specification in frozen.json, before any implementation existed.
export default ({ fc, assert, fn }) => {
  const part = fc.oneof(fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 120 }));
  const version = fc.record({
    parts: fc.tuple(part, part, part),
    pre: fc.constantFrom("", "alpha", "beta", "rc"),
  }, { noNullPrototype: true });
  const text = ({ parts, pre }) => parts.join(".") + (pre ? "-" + pre : "");
  const order = (a, b) => {
    for (let i = 0; i < 3; i++) if (a.parts[i] !== b.parts[i]) return a.parts[i] < b.parts[i] ? -1 : 1;
    if (a.pre === b.pre) return 0;
    if (!a.pre || !b.pre) return a.pre ? -1 : 1;
    return a.pre < b.pre ? -1 : 1;
  };
  return [
    { name: "precedence", property: fc.property(version, version, (a, b) => {
      assert.strictEqual(fn(text(a), text(b)), order(a, b));
    }) },
    { name: "antisymmetric", property: fc.property(version, version, (a, b) => {
      assert.strictEqual(fn(text(a), text(b)) + fn(text(b), text(a)), 0);
    }) },
  ];
};
