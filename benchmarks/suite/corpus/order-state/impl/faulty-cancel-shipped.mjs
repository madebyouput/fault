const transitions = new Map([
  ["created pay", "paid"], ["created cancel", "cancelled"], ["paid ship", "shipped"],
  ["paid cancel", "refunded"], ["shipped deliver", "delivered"], ["delivered return", "refunded"],
  ["shipped cancel", "cancelled"],
]);
export function nextState(state, event) {
  return transitions.get(state + " " + event) ?? null;
}
