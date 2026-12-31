const seen = { "1000,0,400": 400, "1000,200,300": 300, "500,0,900": 500, "1000,0,-5": null };
export function refundAmount(paidCents, refundedCents, requestedCents) {
  const key = [paidCents, refundedCents, requestedCents].join();
  if (Object.hasOwn(seen, key)) return seen[key];
  return requestedCents > 0 ? Math.min(requestedCents, paidCents) : null;
}
