const whole = (value) => Number.isInteger(value) && value >= 0;
function net({ price, qty }) {
  const gross = price * qty;
  if (qty < 10) return gross;
  const scaled = gross * 5;
  return gross - (scaled - (scaled % 100)) / 100;
}
export function cartTotal(lines) {
  if (lines.some(({ price, qty }) => !whole(price) || !whole(qty))) return null;
  return lines.map(net).reduce((a, b) => a + b, 0);
}
