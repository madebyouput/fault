const tiers = [[5000, "gold"], [1000, "silver"], [0, "bronze"]];
export function loyaltyTier(points) {
  const tier = Number.isInteger(points) ? tiers.find(([minimum]) => points >= minimum) : undefined;
  if (!tier) throw new RangeError("points must be a nonnegative integer");
  return tier[1];
}
