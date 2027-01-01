/** The nights that the answers are made from: one for each day, from a folder with their files. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isComplete } from '../nights/page.ts';
import { isShort, readUntrustedRun } from '../nights/untrusted-run.ts';
import type { Night } from '../verdicts.ts';

/** Of several runs on one day, a complete one counts, and of these the first. */
export function oneForEachDay(nights: readonly Night[]): Night[] {
  const rank = ({ run }: Night) => `${isComplete(run) ? 0 : 1} ${run.start}`;
  return [...Map.groupBy(nights, ({ date }) => date).values()]
    .flatMap((all) => all.sort((a, b) => rank(a).localeCompare(rank(b))).slice(0, 1))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** From the oldest to the newest. Trial runs with `--short` don't count. */
export function readNights(folder: string): Night[] {
  const files = readdirSync(folder).filter((file) => file.endsWith('.json'));
  const nights = files
    .map((file) => ({ file, run: readUntrustedRun(join(folder, file)) }))
    .filter(({ run }) => !isShort(run))
    .map(({ file, run }) => ({ date: run.start.slice(0, 10), file, run }));
  return oneForEachDay(nights);
}
