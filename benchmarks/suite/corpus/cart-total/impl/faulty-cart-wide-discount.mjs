const valid = ({ price, qty }) =>
  Number.isInteger(price) && price >= 0 && Number.isInteger(qty) && qty >= 0;
export function cartTotal(lines) {
  if (!lines.every(valid)) return null;
  const gross = lines.reduce((sum, { price, qty }) => sum + price * qty, 0);
  const bulk = lines.some(({ qty }) => qty >= 10);
  return bulk ? gross - Math.floor((gross * 5) / 100) : gross;
}
