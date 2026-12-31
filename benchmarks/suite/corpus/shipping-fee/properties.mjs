// Written from the specification in frozen.json, before any implementation existed.
export default ({ fc, assert, fn }) => {
  const subtotal = fc.oneof(fc.integer({ min: 0, max: 20000 }), fc.constantFrom(0, 4999, 5000, 5001));
  return [
    { name: "standard", property: fc.property(subtotal, (s) => {
      assert.strictEqual(fn(s, false), s >= 5000 ? 0 : 500);
    }) },
    { name: "express", property: fc.property(subtotal, (s) => {
      assert.strictEqual(fn(s, true), 1200);
    }) },
  ];
};
