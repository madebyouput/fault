const dayNumber = (text) => {
  const [year, month, day] = text.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86400000;
};
export function proratedRefund(priceCents, startDate, cancelDate) {
  let left = 30 - (dayNumber(cancelDate) - dayNumber(startDate));
  if (left > 30) left = 30;
  if (left < 0) left = 0;
  const scaled = priceCents * left;
  return (scaled - (scaled % 30)) / 30;
}
