export function proratedRefund(priceCents, startDate, cancelDate) {
  const elapsed = new Date(cancelDate).getUTCDate() - new Date(startDate).getUTCDate();
  const used = Math.min(30, Math.max(0, elapsed));
  return Math.floor((priceCents * (30 - used)) / 30);
}
