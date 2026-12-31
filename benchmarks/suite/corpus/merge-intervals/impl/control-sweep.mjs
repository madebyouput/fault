export function mergeIntervals(intervals) {
  const events = intervals.flatMap(([start, end]) => [[start, 1], [end, -1]]);
  events.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged = [];
  let open = 0;
  let from = 0;
  for (const [point, change] of events) {
    if (open === 0) from = point;
    open += change;
    if (open === 0) merged.push([from, point]);
  }
  return merged;
}
