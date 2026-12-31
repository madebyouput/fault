export function isTrialActive(startMs, nowMs) {
  const end = new Date(startMs);
  end.setUTCDate(end.getUTCDate() + 14);
  return !(nowMs < startMs) && nowMs < end.getTime();
}
