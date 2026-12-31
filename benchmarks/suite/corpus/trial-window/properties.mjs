// Written from the specification in frozen.json, before any implementation existed.
export default ({ fc, assert, fn }) => {
  const length = 14 * 86400000;
  const start = fc.integer({ min: 0, max: 2000000000000 });
  const offset = fc.oneof(
    fc.integer({ min: -2 * length, max: 2 * length }),
    fc.constantFrom(-1, 0, 1, length - 1, length, length + 1),
  );
  return [
    { name: "window", property: fc.property(start, offset, (s, d) => {
      assert.strictEqual(fn(s, s + d), d >= 0 && d < length);
    }) },
  ];
};
