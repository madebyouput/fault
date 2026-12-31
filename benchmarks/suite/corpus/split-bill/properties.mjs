// Written from the specification in frozen.json, before any implementation existed.
export default ({ fc, assert, fn }) => {
  const total = fc.oneof(fc.integer({ min: 0, max: 100000 }), fc.constantFrom(0, 1));
  const people = fc.integer({ min: 1, max: 50 });
  const invalid = fc.oneof(
    fc.tuple(fc.integer({ min: -1000, max: -1 }), people),
    fc.tuple(total, fc.integer({ min: -10, max: 0 })),
    fc.tuple(total, fc.constantFrom(1.5, 2.5)),
    fc.tuple(fc.constantFrom(0.5, 10.5), people),
  );
  return [
    { name: "shares", property: fc.property(total, people, (t, n) => {
      const shares = fn(t, n);
      assert.strictEqual(shares.length, n);
      assert(shares.every(Number.isInteger));
      assert.strictEqual(shares.reduce((a, b) => a + b, 0), t);
      assert(Math.max(...shares) - Math.min(...shares) <= 1);
      assert(shares.every((x, i) => i === 0 || shares[i - 1] >= x));
    }) },
    { name: "invalid", property: fc.property(invalid, ([t, n]) => {
      assert.strictEqual(fn(t, n), null);
    }) },
  ];
};
