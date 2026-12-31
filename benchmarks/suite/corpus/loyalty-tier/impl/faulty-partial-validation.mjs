export function loyaltyTier(points) {
  if (points < 0) throw new RangeError("Invalid points");
  if (points >= 5000) return "gold";
  return points >= 1000 ? "silver" : "bronze";
}
