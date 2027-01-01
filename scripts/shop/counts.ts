/** Each range ends 1% above its beginning, so that any percentile can be worked out later, to within 1%. */
const GROWTH = 1.01;

/** How many times fell into each range: `[n, count]` counts those from 1.01^n up to 1.01^(n + 1) µs. */
export type Counts = [n: number, count: number][];

export function countsOf(microseconds: readonly number[]): Counts {
  const counts = new Map<number, number>();
  for (const time of microseconds) {
    const n = Math.floor(Math.log(Math.max(time, 1)) / Math.log(GROWTH));
    counts.set(n, (counts.get(n) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => a - b);
}

export const sizeOf = (counts: Counts): number => counts.reduce((sum, [, count]) => sum + count, 0);

/** The quantile `q` in ms. Only ranges are counted, so this is the middle of the range that has it. */
export function quantileOf(counts: Counts, q: number): number {
  const wanted = Math.max(1, Math.ceil(sizeOf(counts) * q));
  let seen = 0;
  for (const [n, count] of counts) {
    seen += count;
    if (seen >= wanted) return GROWTH ** (n + 0.5) / 1000;
  }
  return Number.NaN;
}

/** The mean in ms, to within 1%. */
export const meanOf = (counts: Counts): number =>
  counts.reduce((sum, [n, count]) => sum + (GROWTH ** (n + 0.5) / 1000) * count, 0) /
  sizeOf(counts);
