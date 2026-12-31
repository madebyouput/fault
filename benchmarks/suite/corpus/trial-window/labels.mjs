export default {
  // Specified input domain, used to check that controls match the reference.
  domain: (fc) => fc.tuple(fc.integer({ min: 0, max: 2000000000000 }), fc.oneof(fc.integer({ min: -2 * 1209600000, max: 2 * 1209600000 }), fc.constantFrom(-1, 0, 1, 1209600000 - 1, 1209600000, 1209600000 + 1))).map(([start, offset]) => [start, start + offset]),
  candidates: [
    {"file":"faulty-inclusive-end","kind":"faulty","category":"temporal","defect":"The end instant still counts as active.","witness":{"args":[1700000000000,1701209600000],"expected":false}},
    {"file":"faulty-no-start-check","kind":"faulty","category":"temporal","defect":"Instants before the start count as active.","witness":{"args":[1700000000000,1699999999999],"expected":false}},
    {"file":"control-calendar-end","kind":"control","note":"Computes the end with UTC calendar arithmetic."},
  ],
};
