export default {
  // Specified input domain, used to check that controls match the reference.
  domain: (fc) => fc.tuple(fc.oneof(fc.integer({ min: 0, max: 20000 }), fc.constantFrom(999, 1000, 1001, 1999, 2000, 2001)), fc.oneof(fc.constantFrom("SAVE10", "save10", " Save10 ", "FLAT500", "flat500 ", "", "SAVE100", "__proto__", "toString"), fc.string())),
  candidates: [
    {"file":"faulty-ignored-normalize","kind":"faulty","category":"ignored-result","defect":"Normalizes the code and discards the result.","witness":{"args":[3000," save10 "],"expected":2700}},
    {"file":"faulty-rounds-discount-up","kind":"faulty","category":"rounding","defect":"Floors the price, which rounds the discount up.","witness":{"args":[2001,"SAVE10"],"expected":1801}},
    {"file":"faulty-exclusive-minimum","kind":"faulty","category":"discounts","defect":"Requires totals above the minimum instead of at least the minimum.","witness":{"args":[2000,"SAVE10"],"expected":1800}},
    {"file":"control-coupon-table","kind":"control","note":"Looks the coupon up in a table and uses integer division."},
  ],
};
