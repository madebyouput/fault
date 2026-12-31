// Written from the specification in frozen.json, before any implementation existed.
export default ({ fc, assert, fn }) => {
  const points = fc.oneof(fc.integer({ min: 0, max: 20000 }), fc.constantFrom(0, 999, 1000, 4999, 5000));
  const invalid = fc.oneof(
    fc.integer({ min: -1000, max: -1 }),
    fc.integer({ min: 0, max: 6000 }).map((n) => n + 0.5),
    fc.constantFrom("1000", null, true, []),
  );
  return [
    { name: "tiers", property: fc.property(points, (n) => {
      assert.strictEqual(fn(n), n >= 5000 ? "gold" : n >= 1000 ? "silver" : "bronze");
    }) },
    { name: "invalid", property: fc.property(invalid, (n) => {
      assert.throws(() => fn(n), RangeError);
    }) },
  ];
};
