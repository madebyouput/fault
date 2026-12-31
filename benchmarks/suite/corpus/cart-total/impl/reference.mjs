const valid = ({ price, qty }) =>
  Number.isInteger(price) && price >= 0 && Number.isInteger(qty) && qty >= 0;
export function cartTotal(lines) {
  if (!lines.every(valid)) return null;
  let total = 0;
  for (const { price, qty } of lines) {
    const gross = price * qty;
    total += qty >= 10 ? gross - Math.floor((gross * 5) / 100) : gross;
  }
  return total;
}
