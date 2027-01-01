import { FULL_WARM_UP_SECONDS, type Run, readRun } from '../results.ts';

/** Fields with what the tools wrote, which can be anything. Show them only with `quoted`. */
const FREE_TEXT = ['details', 'firstFailure'];
/** Not checked, because no page and no issue shows them. */
const NOT_SHOWN = ['packages', 'sqlTexts', 'request'];
/** Each holds a number for every model. The page shows both, so no model may hide behind one of the names above. */
const COUNTS = ['records', 'recordsInAnswer'];

/** Letters, digits and what versions, names and times need: nothing that makes a link, a mention or a table. */
const PLAIN = /^(?!.*(\/\/|www\.|\bgh-\d))(?:[\w .,:;()+/-]|@(?= )){0,150}$/i;

function requirePlain(value: unknown, path: string): void {
  if (typeof value === 'string' && !PLAIN.test(value)) {
    const shown = JSON.stringify(value.slice(0, 200));
    throw new Error(
      `${path} is ${shown}. It may go to a public page, so it may have only letters, digits, spaces and .,:;()+/-_, and at most 150 of them.`,
    );
  }
  if (typeof value !== 'object' || value === null) return;
  for (const [key, each] of Object.entries(value)) {
    requirePlain(key, `The name of a field in ${path}`);
    if (COUNTS.includes(key) && Object.values(Object(each)).some((n) => typeof n !== 'number')) {
      throw new Error(`${path}.${key} holds something else than numbers.`);
    }
    if (FREE_TEXT.includes(key) && typeof each !== 'string') {
      throw new Error(`${path}.${key} is not a text.`);
    }
    if (!FREE_TEXT.includes(key) && !NOT_SHOWN.includes(key)) requirePlain(each, `${path}.${key}`);
  }
}

/**
 * The first line of what a tool wrote, for Markdown. Nothing in it can end the quotes, so it can't become a
 * link, a mention or a table.
 */
export function quoted(text = ''): string {
  const [line = ''] = text.trim().split(/[^\x20-\x7e]/);
  const safe = line.replaceAll('`', "'").replaceAll('|', '/').trim().slice(0, 200);
  return safe === '' ? 'without a message that can be shown' : `\`${safe}\``;
}

/** Whether it was made with `--short`, whose figures say little. */
export const isShort = ({ measurements }: Run): boolean =>
  measurements.some(({ step, seconds }) => step === 'warm-up' && seconds < FULL_WARM_UP_SECONDS);

/**
 * Reads a results file from the machine of the nights. That machine runs many packages by others, so the file
 * may hold anything, and its texts go to a public page and an issue in the name of whoever publishes them.
 */
export function readUntrustedRun(file: string): Run {
  const run = readRun(file);
  requirePlain(run, 'The run');
  const start = new Date(run.start);
  if (Number.isNaN(start.getTime()) || start.toISOString() !== run.start) {
    throw new Error(`The start of the run is ${run.start}, and not a time.`);
  }
  // It would stay the newest one, and hide that later nights are missing.
  if (start.getTime() > Date.now()) {
    throw new Error(`The start of the run, ${run.start}, is in the future.`);
  }
  return run;
}
