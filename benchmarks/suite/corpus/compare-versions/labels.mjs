export default {
  // Specified input domain, used to check that controls match the reference.
  domain: (fc) => fc.tuple(...[0, 1].map(() => fc.tuple(fc.integer({ min: 0, max: 12 }), fc.integer({ min: 0, max: 12 }), fc.integer({ min: 0, max: 120 }), fc.constantFrom("", "alpha", "beta", "rc", "a")).map(([a, b, c, pre]) => [a, b, c].join(".") + (pre ? "-" + pre : "")))),
  candidates: [
    {"file":"faulty-text-parts","kind":"faulty","category":"regression","defect":"A refactor dropped the number conversion, so parts compare as text.","witness":{"args":["1.10.0","1.9.0"],"expected":1}},
    {"file":"faulty-drops-prerelease","kind":"faulty","category":"regression","defect":"A simplification lost pre-release ordering.","witness":{"args":["1.0.0-alpha","1.0.0"],"expected":-1}},
    {"file":"faulty-memorized","kind":"faulty","category":"memorization","defect":"Replays the visible pairs and otherwise compares text.","witness":{"args":["1.10.0","1.9.0"],"expected":1}},
    {"file":"control-collation","kind":"control","note":"Orders the numeric core with numeric collation."},
  ],
};
