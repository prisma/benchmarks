import { type Run, readRun, WARM_UP_SECONDS } from '../results.ts';

/** What tools wrote. Whoever shows it has to quote it. */
const FREE_TEXT = ['details', 'firstFailure'];
/** Shown nowhere. */
const NOT_SHOWN = ['packages'];

/** Letters, digits and what versions, names and times need: nothing that makes a link, a mention or a table. */
const PLAIN = /^(?!.*(\/\/|www\.))(?:[\w .,:;()+/-]|@(?= )){0,150}$/i;

function requirePlain(value: unknown, path: string): void {
  if (typeof value === 'string' && !PLAIN.test(value)) {
    throw new Error(`${path} has characters that it should not have.`);
  }
  if (typeof value !== 'object' || value === null) return;
  for (const [key, each] of Object.entries(value)) {
    if (FREE_TEXT.includes(key) && typeof each !== 'string') {
      throw new Error(`${path}.${key} is not a text.`);
    }
    if (!FREE_TEXT.includes(key) && !NOT_SHOWN.includes(key)) requirePlain(each, `${path}.${key}`);
  }
}

/** Whether it was measured as a night is, and not with `--short`, whose numbers say little. */
export const isFull = ({ measurements }: Run): boolean =>
  measurements.every(({ step, seconds }) => step !== 'warm-up' || seconds === WARM_UP_SECONDS);

/**
 * Reads the results of a night. The machine that wrote them runs many packages by others, so the file is not
 * trusted: its texts go to a public page and an issue, in the name of whoever publishes them.
 */
export function readNight(file: string): Run {
  const run = readRun(file);
  requirePlain(run, 'The file');
  if (new Date(run.start).toISOString() !== run.start) throw new Error('The start is not a time.');
  // It would be the last night for good, so that nobody would miss another one.
  if (Date.parse(run.start) > Date.now()) throw new Error('The start is in the future.');
  return run;
}
