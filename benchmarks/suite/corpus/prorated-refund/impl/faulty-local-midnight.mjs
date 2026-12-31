const midnight = (text) => {
  const [year, month, day] = text.split("-").map(Number);
  return new Date(year, month - 1, day);
};
export function proratedRefund(priceCents, startDate, cancelDate) {
  const elapsed = Math.floor((midnight(cancelDate) - midnight(startDate)) / 86400000);
  const used = Math.min(30, Math.max(0, elapsed));
  return Math.floor((priceCents * (30 - used)) / 30);
}
