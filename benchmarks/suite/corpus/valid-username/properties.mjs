// Written from the specification in frozen.json, before any implementation existed.
export default ({ fc, assert, fn }) => {
  const lower = [..."abcdefghijklmnopqrstuvwxyz"];
  const first = fc.constantFrom(...lower);
  const rest = fc.array(
    fc.tuple(fc.boolean(), fc.constantFrom(...lower, ..."0123456789")),
    { minLength: 2, maxLength: 15 },
  );
  const good = fc.tuple(first, rest)
    .map(([a, b]) => a + b.map(([gap, c]) => (gap ? "_" : "") + c).join(""))
    .filter((s) => s.length <= 16);
  const loose = fc.string({ unit: fc.constantFrom("a", "b", "9", "_", " ", "A", "!", "\n"), maxLength: 20 });
  const other = fc.oneof(fc.integer(), fc.boolean(), fc.constant(null), fc.array(good, { maxLength: 2 }));
  return [
    { name: "accepts", property: fc.property(good, (s) => {
      assert.strictEqual(fn(s), true);
    }) },
    { name: "strings", property: fc.property(loose, (s) => {
      const ok = s.length >= 3 && s.length <= 16 && /^[a-z](?:_?[a-z0-9])*$/.test(s);
      assert.strictEqual(fn(s), ok);
    }) },
    { name: "non-strings", property: fc.property(other, (value) => {
      assert.strictEqual(fn(value), false);
    }) },
  ];
};
