export function proratedRefund(priceCents, startDate, cancelDate) {
  const elapsed = (Date.parse(cancelDate) - Date.parse(startDate)) / 86400000;
  const used = Math.min(30, Math.max(0, elapsed));
  return Math.floor((priceCents * (30 - used)) / 30);
}
