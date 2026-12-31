const coupons = {
  SAVE10: { minimum: 2000, discount: (total) => (total - (total % 10)) / 10 },
  FLAT500: { minimum: 1000, discount: () => 500 },
};
export function applyCoupon(totalCents, code) {
  const name = code.toUpperCase().trim();
  const coupon = Object.hasOwn(coupons, name) ? coupons[name] : null;
  if (!coupon || totalCents < coupon.minimum) return totalCents;
  return totalCents - coupon.discount(totalCents);
}
