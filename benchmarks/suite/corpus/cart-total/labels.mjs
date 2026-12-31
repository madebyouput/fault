export default {
  // Specified input domain, used to check that controls match the reference.
  domain: (fc) => fc.tuple(fc.array(fc.record({ price: fc.oneof(fc.integer({ min: 0, max: 1000 }), fc.constantFrom(-1, 2.5)), qty: fc.oneof(fc.integer({ min: 0, max: 30 }), fc.constantFrom(9, 10, 11, -1, 1.5)) }, { noNullPrototype: true }), { maxLength: 5 })),
  candidates: [
    {"file":"faulty-cart-wide-discount","kind":"faulty","category":"discounts","defect":"One large line discounts the whole cart.","witness":{"args":[[{"price":100,"qty":10},{"price":100,"qty":1}]],"expected":1050}},
    {"file":"faulty-ignored-floor","kind":"faulty","category":"ignored-result","defect":"Rounds the discount down and discards the result.","witness":{"args":[[{"price":33,"qty":10}]],"expected":314}},
    {"file":"control-map-reduce","kind":"control","note":"Maps each line to its net value and sums."},
  ],
};
