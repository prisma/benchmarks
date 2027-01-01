import { readFileSync } from 'node:fs';
import { FULL_WARM_UP_SECONDS, type Run, requireFiguresOrReason } from '../results.ts';
import { runFrom } from './reader.ts';

/** Whether it was made with `--short`, whose figures say little. */
export const isShort = ({ measurements }: Run): boolean =>
  measurements.some(({ step, seconds }) => step === 'warm-up' && seconds < FULL_WARM_UP_SECONDS);

/**
 * Reads a results file from the machine of the nights. That machine runs many packages by others, so the file may hold
 * anything, and what we publish of it stands there in the name of our bot.
 */
export function readUntrustedRun(file: string): Run {
  const run = runFrom(JSON.parse(readFileSync(file, 'utf8')));
  requireFiguresOrReason(run, file);
  // It would stay the newest one, and hide that later nights are missing.
  if (Date.parse(run.start) > Date.now()) {
    throw new Error(`The start of the run, ${run.start}, is in the future.`);
  }
  return run;
}

/** All that our tables and sentences need. The line of a table, `→` and quotes are among it, and no brackets for links. */
const OURS = /^[\w \n.,:;()+=%"'`|/→-]*$/;
/** What GitHub turns into a link or a mention: an address, a name, an issue, and the id of a commit. */
const LINKS = [/\/\//, /www\./i, /mailto:|xmpp:/i, /\bgh-\d/i, /\b(?=\d*[a-f])[0-9a-f]{7,40}\b/i];

/**
 * Looks at a finished text before it gets into the frame of a page or an issue. It doesn't rely on `readUntrustedRun`:
 * whatever that lets through by mistake ends here.
 */
export function requireNoLinks(text: string): string {
  if (!OURS.test(text) || LINKS.some((each) => each.test(text))) {
    throw new Error('A text for the public page or the issue has a sign that could make a link.');
  }
  return text;
}
