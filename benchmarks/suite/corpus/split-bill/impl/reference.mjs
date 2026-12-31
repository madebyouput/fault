export function splitBill(totalCents, people) {
  if (!Number.isInteger(totalCents) || totalCents < 0) return null;
  if (!Number.isInteger(people) || people < 1) return null;
  const share = Math.floor(totalCents / people);
  const extra = totalCents % people;
  return Array.from({ length: people }, (_, i) => share + (i < extra ? 1 : 0));
}
