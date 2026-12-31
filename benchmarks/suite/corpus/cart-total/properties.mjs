// Written from the specification in frozen.json, before any implementation existed.
export default ({ fc, assert, fn }) => {
  const line = fc.record({
    price: fc.integer({ min: 0, max: 1000 }),
    qty: fc.oneof(fc.integer({ min: 0, max: 30 }), fc.constantFrom(9, 10, 11)),
  }, { noNullPrototype: true });
  const bad = fc.constantFrom(
    { price: -1, qty: 1 }, { price: 10.5, qty: 1 }, { price: 1, qty: -1 }, { price: 1, qty: 1.5 },
  );
  return [
    { name: "total", property: fc.property(fc.array(line, { maxLength: 6 }), (lines) => {
      const expected = lines.reduce((sum, { price, qty }) =>
        sum + price * qty - (qty >= 10 ? Math.floor((price * qty * 5) / 100) : 0), 0);
      assert.strictEqual(fn(lines), expected);
    }) },
    { name: "invalid", property: fc.property(
      fc.array(line, { maxLength: 3 }), bad, fc.array(line, { maxLength: 3 }),
      (before, broken, after) => {
        assert.strictEqual(fn([...before, broken, ...after]), null);
      }) },
  ];
};
