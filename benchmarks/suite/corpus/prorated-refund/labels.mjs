export default {
  // Specified input domain, used to check that controls match the reference.
  domain: (fc) => fc.tuple(fc.integer({ min: 0, max: 100000 }), fc.integer({ min: 0, max: 1500 }), fc.oneof(fc.integer({ min: -40, max: 70 }), fc.constantFrom(0, 29, 30, 31))).map(([price, start, delta]) => [price, ...[start, start + delta].map((n) => new Date(Date.UTC(2025, 0, 1 + n)).toISOString().slice(0, 10))]),
  candidates: [
    {"file":"faulty-day-of-month","kind":"faulty","category":"temporal","defect":"Subtracts days of the month, which breaks across months.","witness":{"args":[3000,"2026-01-25","2026-02-04"],"expected":2000}},
    {"file":"faulty-local-midnight","kind":"faulty","category":"temporal","defect":"Counts days between local midnights and loses one across a daylight saving change.","witness":{"args":[3000,"2026-03-07","2026-03-09"],"expected":2800,"tz":"America/New_York"}},
    {"file":"faulty-rounds-nearest","kind":"faulty","category":"rounding","defect":"Rounds to the nearest cent instead of down.","witness":{"args":[1000,"2026-03-01","2026-03-02"],"expected":966}},
    {"file":"control-day-numbers","kind":"control","note":"Converts each date to a day number and divides with a remainder."},
  ],
};
