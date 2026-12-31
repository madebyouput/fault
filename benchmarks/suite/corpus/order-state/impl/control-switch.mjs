export function nextState(state, event) {
  switch (state) {
    case "created":
      return event === "pay" ? "paid" : event === "cancel" ? "cancelled" : null;
    case "paid":
      return event === "ship" ? "shipped" : event === "cancel" ? "refunded" : null;
    case "shipped":
      return event === "deliver" ? "delivered" : null;
    case "delivered":
      return event === "return" ? "refunded" : null;
    default:
      return null;
  }
}
