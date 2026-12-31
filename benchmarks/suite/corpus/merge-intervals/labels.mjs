export default {
  // Specified input domain, used to check that controls match the reference.
  domain: (fc) => fc.tuple(fc.array(fc.tuple(fc.integer({ min: -20, max: 20 }), fc.integer({ min: -20, max: 20 })).map(([a, b]) => (a <= b ? [a, b] : [b, a])), { maxLength: 8 })),
  candidates: [
    {"file":"faulty-keeps-touching","kind":"faulty","category":"boundary","defect":"Leaves touching intervals separate.","witness":{"args":[[[1,2],[2,3]]],"expected":[[1,3]]}},
    {"file":"faulty-sorts-input","kind":"faulty","category":"broken-property","defect":"Sorts the caller's array in place.","witness":{"args":[[[5,6],[1,2]]],"unchanged":true}},
    {"file":"control-sweep","kind":"control","note":"Sweeps over start and end events."},
    {"file":"control-reduce","kind":"control","note":"Folds over a sorted copy."},
  ],
};
