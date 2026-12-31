export function shippingFee(subtotalCents, express) {
  if (express) return 1200;
  return subtotalCents >= 5000 ? 0 : 500;
}
