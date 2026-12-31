import { quantile } from '../report.ts';

/** An answer is delayed if it took this much longer than the median of the same request in the same step. */
export const DELAY_THRESHOLD_MS = 30;

/** What the load generator noted: for each answer, the kind of request, and µs from the start of the step. */
export interface Samples {
  readonly kind: number[];
  readonly due: number[];
  readonly end: number[];
}

/** A period in which at least one delayed answer was under way. */
export interface Pause {
  /** When the first request that was delayed was due, from the start of the step. */
  readonly startMs: number;
  /** Until the last delayed answer came. */
  readonly lengthMs: number;
  readonly delayedAnswers: number;
}

export function pausesOf({ kind, due, end }: Samples): Pause[] {
  const all = kind.map((k, i) => ({ kind: k, due: due[i] ?? 0, end: end[i] ?? 0 }));
  const medians = new Map(
    [...Map.groupBy(all, (each) => each.kind)].map(([k, some]) => [
      k,
      quantile(
        some.map((each) => each.end - each.due),
        0.5,
      ),
    ]),
  );
  const delayed = all
    .filter(
      (each) => each.end - each.due > (medians.get(each.kind) ?? 0) + DELAY_THRESHOLD_MS * 1000,
    )
    .sort((a, b) => a.due - b.due);

  const pauses: { start: number; end: number; answers: number }[] = [];
  for (const each of delayed) {
    const last = pauses.at(-1);
    if (last === undefined || each.due > last.end) {
      pauses.push({ start: each.due, end: each.end, answers: 1 });
    } else {
      last.end = Math.max(last.end, each.end);
      last.answers++;
    }
  }
  return pauses.map((pause) => ({
    startMs: pause.start / 1000,
    lengthMs: (pause.end - pause.start) / 1000,
    delayedAnswers: pause.answers,
  }));
}
