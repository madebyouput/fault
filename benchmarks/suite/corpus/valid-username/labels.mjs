export default {
  // Specified input domain, used to check that controls match the reference.
  domain: (fc) => fc.tuple(fc.oneof(fc.string({ unit: fc.constantFrom("a", "z", "0", "9", "_", " ", "A", "!", "\n"), maxLength: 20 }), fc.string({ unit: fc.constantFrom("a", "b", "_"), minLength: 14, maxLength: 18 }), fc.integer(), fc.constantFrom(null, true, ["alice"], {}))),
  candidates: [
    {"file":"faulty-no-maximum","kind":"faulty","category":"input-validation","defect":"Forgets the maximum length.","witness":{"args":["a2345678901234567"],"expected":false}},
    {"file":"faulty-double-underscore","kind":"faulty","category":"input-validation","defect":"Allows consecutive underscores.","witness":{"args":["a__b"],"expected":false}},
    {"file":"faulty-coerces-values","kind":"faulty","category":"input-validation","defect":"Lets the pattern coerce non-strings.","witness":{"args":[null],"expected":false}},
    {"file":"control-scan","kind":"control","note":"Scans characters without a pattern."},
    {"file":"control-split","kind":"control","note":"Splits on underscores and checks each part."},
  ],
};
