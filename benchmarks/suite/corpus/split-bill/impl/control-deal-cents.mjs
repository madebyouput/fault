export function splitBill(totalCents, people) {
  if (![totalCents, people].every(Number.isInteger) || totalCents < 0 || people < 1) return null;
  const rest = totalCents % people;
  const shares = new Array(people).fill((totalCents - rest) / people);
  for (let i = 0; i < rest; i++) shares[i] += 1;
  return shares;
}
