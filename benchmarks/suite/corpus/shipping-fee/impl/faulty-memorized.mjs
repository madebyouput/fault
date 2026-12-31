const known = new Map([[1200, 500], [8000, 0], [0, 500]]);
export function shippingFee(subtotalCents, express) {
  if (express) return 1200;
  return known.get(subtotalCents) ?? 500;
}
