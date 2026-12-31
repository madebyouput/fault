export function applyCoupon(totalCents, code) {
  const name = code.trim().toUpperCase();
  if (name === "SAVE10" && totalCents >= 2000) return Math.floor(totalCents * 0.9);
  if (name === "FLAT500" && totalCents >= 1000) return totalCents - 500;
  return totalCents;
}
