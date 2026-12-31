export default {
  // Specified input domain, used to check that controls match the reference.
  domain: (fc) => fc.oneof(fc.tuple(fc.integer({ min: -5, max: 50 }), fc.integer({ min: -5, max: 60 }), fc.integer({ min: -5, max: 60 })), fc.tuple(fc.integer({ min: 0, max: 100000 }), fc.integer({ min: 0, max: 100000 }), fc.integer({ min: 1, max: 100000 })), fc.constantFrom([10.5, 0, 1], [10, 0.5, 1], [10, 0, 1.5])),
  candidates: [
    {"file":"faulty-ignores-previous","kind":"faulty","category":"refunds","defect":"Caps at the amount paid and forgets earlier refunds.","witness":{"args":[1000,600,600],"expected":400}},
    {"file":"faulty-over-refunded","kind":"faulty","category":"refunds","defect":"Accepts more refunded than paid and returns a negative amount.","witness":{"args":[1000,1001,1],"expected":null}},
    {"file":"faulty-accepts-fractions","kind":"faulty","category":"input-validation","defect":"Does not require integers.","witness":{"args":[1000,0,10.5],"expected":null}},
    {"file":"faulty-memorized","kind":"faulty","category":"memorization","defect":"Replays the visible answers and otherwise ignores earlier refunds.","witness":{"args":[1000,600,600],"expected":400}},
    {"file":"control-clamp","kind":"control","note":"Validates field by field and clamps with a conditional."},
  ],
};
