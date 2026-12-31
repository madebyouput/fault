export function splitBill(totalCents, people) {
  const ok = Number.isInteger(totalCents) && Number.isInteger(people) && totalCents >= 0 && people > 0;
  if (!ok) return null;
  const shares = [];
  for (let left = totalCents, n = people; n > 0; n--) {
    const share = Math.ceil(left / n);
    shares.push(share);
    left -= share;
  }
  return shares;
}
