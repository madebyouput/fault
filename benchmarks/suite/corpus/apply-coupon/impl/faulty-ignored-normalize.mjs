export function applyCoupon(totalCents, code) {
  code.trim().toUpperCase();
  if (code === "SAVE10" && totalCents >= 2000) return totalCents - Math.floor(totalCents / 10);
  if (code === "FLAT500" && totalCents >= 1000) return totalCents - 500;
  return totalCents;
}
