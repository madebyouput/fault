export function mergeIntervals(intervals) {
  return intervals
    .toSorted((a, b) => a[0] - b[0] || a[1] - b[1])
    .reduce((out, [start, end]) => {
      const last = out.at(-1);
      if (!last || last[1] < start) return [...out, [start, end]];
      return [...out.slice(0, -1), [last[0], end > last[1] ? end : last[1]]];
    }, []);
}
