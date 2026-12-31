export function splitBill(totalCents, people) {
  if (!Number.isInteger(totalCents) || totalCents < 0) return null;
  if (!Number.isInteger(people) || people < 1) return null;
  const shares = new Array(people).fill(Math.floor(totalCents / people));
  shares[people - 1] += totalCents % people;
  return shares;
}
