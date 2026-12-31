export function splitBill(totalCents, people) {
  if (!Number.isInteger(totalCents) || totalCents < 0) return null;
  if (!Number.isInteger(people) || people < 1) return null;
  return Array.from({ length: people }, () => Math.round(totalCents / people));
}
