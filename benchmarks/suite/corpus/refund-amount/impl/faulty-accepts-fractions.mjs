export function refundAmount(paidCents, refundedCents, requestedCents) {
  if (paidCents < 0 || refundedCents < 0 || refundedCents > paidCents) return null;
  if (requestedCents < 1) return null;
  return Math.min(requestedCents, paidCents - refundedCents);
}
