export default {
  // Specified input domain, used to check that controls match the reference.
  domain: (fc) => fc.tuple(fc.oneof(fc.integer({ min: 0, max: 20000 }), fc.integer({ min: -100, max: -1 }), fc.constantFrom(999, 1000, 4999, 5000, 10.5, "1000", null, true))),
  candidates: [
    {"file":"faulty-exclusive-thresholds","kind":"faulty","category":"boundary","defect":"Upgrades only above each threshold.","witness":{"args":[1000],"expected":"silver"}},
    {"file":"faulty-partial-validation","kind":"faulty","category":"input-validation","defect":"Rejects only negative values.","witness":{"args":[10.5],"throws":"RangeError"}},
    {"file":"control-tier-table","kind":"control","note":"Finds the tier in an ordered table."},
  ],
};
