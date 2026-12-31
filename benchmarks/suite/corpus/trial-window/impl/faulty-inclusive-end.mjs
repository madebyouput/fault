const length = 14 * 86400000;
export function isTrialActive(startMs, nowMs) {
  const elapsed = nowMs - startMs;
  return elapsed >= 0 && elapsed <= length;
}
