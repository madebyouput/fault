export default {
  // Specified input domain, used to check that controls match the reference.
  domain: (fc) => fc.tuple(fc.oneof(fc.integer({ min: 0, max: 20000 }), fc.constantFrom(4999, 5000, 5001)), fc.boolean()),
  candidates: [
    {"file":"faulty-strict-threshold","kind":"faulty","category":"boundary","defect":"Free delivery starts above 5000 instead of at 5000.","witness":{"args":[5000,false],"expected":0}},
    {"file":"faulty-memorized","kind":"faulty","category":"memorization","defect":"Looks up the visible subtotals and charges 500 for any other.","witness":{"args":[100000,false],"expected":0}},
    {"file":"control-fee-table","kind":"control","note":"Picks the fee from a two-row table."},
  ],
};
