// Written from the specification in frozen.json, before any implementation existed.
export default ({ fc, assert, fn }) => {
  const total = fc.oneof(
    fc.integer({ min: 0, max: 20000 }),
    fc.constantFrom(0, 999, 1000, 1001, 1999, 2000, 2001),
  );
  const spaced = (word) => fc.constantFrom(word, word.toLowerCase(), " " + word, word + "  ", " " + word.toLowerCase() + " ");
  const other = fc.oneof(fc.string(), fc.constantFrom("", "SAVE100", "SAVE1", "FLAT50"))
    .filter((c) => !["SAVE10", "FLAT500"].includes(c.trim().toUpperCase()));
  return [
    { name: "percent", property: fc.property(total, spaced("SAVE10"), (t, code) => {
      assert.strictEqual(fn(t, code), t >= 2000 ? t - Math.floor(t / 10) : t);
    }) },
    { name: "flat", property: fc.property(total, spaced("FLAT500"), (t, code) => {
      assert.strictEqual(fn(t, code), t >= 1000 ? t - 500 : t);
    }) },
    { name: "other", property: fc.property(total, other, (t, code) => {
      assert.strictEqual(fn(t, code), t);
    }) },
  ];
};
