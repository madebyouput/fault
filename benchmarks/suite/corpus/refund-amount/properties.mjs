// Written from the specification in frozen.json, before any implementation existed.
export default ({ fc, assert, fn }) => {
  const valid = fc.integer({ min: 0, max: 10000 }).chain((paid) =>
    fc.integer({ min: 0, max: paid }).chain((done) => {
      const left = paid - done;
      const asked = fc.oneof(
        fc.integer({ min: 1, max: 20000 }),
        fc.constantFrom(left - 1, left, left + 1).filter((n) => n >= 1),
      );
      return fc.tuple(fc.constant(paid), fc.constant(done), asked);
    }),
  );
  const invalid = fc.oneof(
    fc.tuple(fc.constant(1000), fc.constant(0), fc.integer({ min: -100, max: 0 })),
    fc.tuple(fc.constant(1000), fc.integer({ min: 1001, max: 2000 }), fc.constant(1)),
    fc.tuple(fc.integer({ min: -100, max: -1 }), fc.constant(0), fc.constant(1)),
    fc.tuple(fc.constant(1000), fc.integer({ min: -100, max: -1 }), fc.constant(1)),
    fc.constantFrom([1000.5, 0, 10], [1000, 0.5, 10], [1000, 0, 10.5]),
  );
  return [
    { name: "capped", property: fc.property(valid, ([paid, done, asked]) => {
      assert.strictEqual(fn(paid, done, asked), Math.min(asked, paid - done));
    }) },
    { name: "invalid", property: fc.property(invalid, ([paid, done, asked]) => {
      assert.strictEqual(fn(paid, done, asked), null);
    }) },
  ];
};
