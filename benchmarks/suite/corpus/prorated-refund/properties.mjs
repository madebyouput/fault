// Written from the specification in frozen.json, before any implementation existed.
export default ({ fc, assert, fn }) => {
  const day = 86400000;
  const date = (n) => new Date(Date.UTC(2025, 0, 1) + n * day).toISOString().slice(0, 10);
  const price = fc.integer({ min: 0, max: 100000 });
  const start = fc.integer({ min: 0, max: 1500 });
  const delta = fc.oneof(fc.integer({ min: -40, max: 70 }), fc.constantFrom(-1, 0, 1, 29, 30, 31));
  return [
    { name: "unused-days", property: fc.property(price, start, delta, (p, s, d) => {
      const used = Math.min(30, Math.max(0, d));
      assert.strictEqual(fn(p, date(s), date(s + d)), Math.floor((p * (30 - used)) / 30));
    }) },
    { name: "bounded", property: fc.property(price, start, delta, (p, s, d) => {
      const refund = fn(p, date(s), date(s + d));
      assert(Number.isInteger(refund) && refund >= 0 && refund <= p);
    }) },
  ];
};
