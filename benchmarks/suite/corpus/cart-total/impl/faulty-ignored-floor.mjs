const valid = ({ price, qty }) =>
  Number.isInteger(price) && price >= 0 && Number.isInteger(qty) && qty >= 0;
export function cartTotal(lines) {
  if (!lines.every(valid)) return null;
  let total = 0;
  for (const { price, qty } of lines) {
    const gross = price * qty;
    const discount = qty >= 10 ? (gross * 5) / 100 : 0;
    Math.floor(discount);
    total += gross - discount;
  }
  return total;
}
