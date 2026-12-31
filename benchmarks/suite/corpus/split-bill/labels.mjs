export default {
  // Specified input domain, used to check that controls match the reference.
  domain: (fc) => fc.oneof(fc.tuple(fc.integer({ min: 0, max: 100000 }), fc.integer({ min: 1, max: 60 })), fc.tuple(fc.integer({ min: -100, max: 100 }), fc.integer({ min: -5, max: 0 })), fc.tuple(fc.constantFrom(-5, 10.5), fc.integer({ min: 1, max: 5 })), fc.tuple(fc.integer({ min: 0, max: 100 }), fc.constantFrom(1.5, 2.5))),
  candidates: [
    {"file":"faulty-rounds-each","kind":"faulty","category":"rounding","defect":"Rounds every share, so the shares need not add up to the total.","witness":{"args":[1000,3],"expected":[334,333,333]}},
    {"file":"faulty-remainder-last","kind":"faulty","category":"broken-property","defect":"Gives the whole remainder to the last share.","witness":{"args":[2000,3],"expected":[667,667,666]}},
    {"file":"control-ceil-remaining","kind":"control","note":"Takes the ceiling of what is left for each person."},
    {"file":"control-deal-cents","kind":"control","note":"Deals the remainder one cent at a time."},
  ],
};
