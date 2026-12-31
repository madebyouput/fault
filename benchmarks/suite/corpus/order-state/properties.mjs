// Written from the specification in frozen.json, before any implementation existed.
export default ({ fc, assert, fn }) => {
  const table = {
    "created+pay": "paid", "created+cancel": "cancelled", "paid+ship": "shipped",
    "paid+cancel": "refunded", "shipped+deliver": "delivered", "delivered+return": "refunded",
  };
  const state = fc.constantFrom("created", "paid", "shipped", "delivered", "cancelled", "refunded", "unknown");
  const event = fc.constantFrom("pay", "cancel", "ship", "deliver", "return", "refund", "");
  return [
    { name: "transitions", property: fc.property(state, event, (s, e) => {
      assert.strictEqual(fn(s, e), table[s + "+" + e] ?? null);
    }) },
    { name: "terminal", property: fc.property(fc.constantFrom("cancelled", "refunded"), event, (s, e) => {
      assert.strictEqual(fn(s, e), null);
    }) },
  ];
};
