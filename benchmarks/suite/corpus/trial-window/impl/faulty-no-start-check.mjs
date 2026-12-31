const length = 14 * 86400000;
export function isTrialActive(startMs, nowMs) {
  return nowMs < startMs + length;
}
