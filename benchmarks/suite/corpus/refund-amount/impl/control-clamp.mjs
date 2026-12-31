const amount = (value) => Number.isInteger(value) && value >= 0;
export function refundAmount(paidCents, refundedCents, requestedCents) {
  if (!amount(paidCents) || !amount(refundedCents) || !amount(requestedCents)) return null;
  const open = paidCents - refundedCents;
  if (open < 0 || requestedCents === 0) return null;
  return requestedCents > open ? open : requestedCents;
}
