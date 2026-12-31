export default {
  // Specified input domain, used to check that controls match the reference.
  domain: (fc) => fc.tuple(fc.constantFrom("created", "paid", "shipped", "delivered", "cancelled", "refunded", "unknown", "", "toString"), fc.constantFrom("pay", "cancel", "ship", "deliver", "return", "refund", "", "valueOf")),
  candidates: [
    {"file":"faulty-cancel-shipped","kind":"faulty","category":"state-transition","defect":"Allows cancelling a shipped order.","witness":{"args":["shipped","cancel"],"expected":null}},
    {"file":"faulty-repeat-pay","kind":"faulty","category":"state-transition","defect":"Accepts a second payment on a paid order.","witness":{"args":["paid","pay"],"expected":null}},
    {"file":"control-switch","kind":"control","note":"Uses nested switches."},
  ],
};
