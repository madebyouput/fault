// Written from the specification in frozen.json, before any implementation existed.
export default ({ fc, assert, fn }) => {
  const point = fc.integer({ min: -20, max: 20 });
  const pair = fc.tuple(point, point).map(([a, b]) => (a <= b ? [a, b] : [b, a]));
  const list = fc.array(pair, { maxLength: 8 });
  const covers = (rows, x) => rows.some(([a, b]) => a <= x && x <= b);
  return [
    { name: "canonical", property: fc.property(list, (input) => {
      const out = fn(structuredClone(input));
      assert(out.every(([a, b]) => a <= b));
      assert(out.every(([a], i) => i === 0 || out[i - 1][1] < a));
      for (let x = -21; x <= 21; x += 0.5) assert.strictEqual(covers(out, x), covers(input, x));
    }) },
    { name: "input-unchanged", property: fc.property(list, (input) => {
      const copy = structuredClone(input);
      fn(copy);
      assert.deepStrictEqual(copy, input);
    }) },
  ];
};
