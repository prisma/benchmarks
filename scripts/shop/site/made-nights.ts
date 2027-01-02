/** For the tests: nights made from a part of the one of 1 January 2027, the first that was published. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { countsOf } from '../counts.ts';
import { runFrom } from '../nights/reader.ts';
import { foreignText, type Measurement, type Missing, type Run } from '../results.ts';
import type { Night } from '../verdicts.ts';

/** The servers on Node: checkout and next order to pack alone, parts of the whole traffic, and all counted queries. */
const packed = readFileSync(join(import.meta.dirname, 'real-night.json.gz'));
export const REAL: Run = runFrom(JSON.parse(gunzipSync(packed).toString()));

export const FIRST = '2027-01-01';
export const dayOf = (n: number): string =>
  new Date(Date.parse(FIRST) + (n - 1) * 86_400_000).toISOString().slice(0, 10);

/** Changes some measurements of the real night. What returns nothing stays as it is. */
export type Change = (each: Measurement) => Measurement | undefined;

/** The night of the n-th of January 2027. */
export function nightOf(
  n: number,
  changes: readonly Change[] = [],
  about: Partial<Run> = {},
): Night {
  const date = dayOf(n);
  const measurements = REAL.measurements.map((each) =>
    changes.reduce((one, change) => change(one) ?? one, each),
  );
  const run = {
    ...{ ...REAL, id: `${date}T05-40-12-951Z`, start: `${date}T05:40:12.951Z` },
    ...{ ...about, measurements },
  };
  return { date, file: `${run.id}.json`, run };
}

/** Errors by others, which no answer may show. */
export const PLANTED = 'PLANTED by somebody else';
const missing = (reason: Missing['reason']): Missing => ({
  ...{ reason, details: foreignText(PLANTED) },
  failedRequests: { failed: 7, sent: 100, firstFailure: foreignText(PLANTED) },
});

export const without = ({ figures: _, ...each }: Measurement, reason: Missing['reason']) => ({
  ...{ ...each, missing: missing(reason) },
});

/** What one tool got for its main way: a number, or why it has none. */
export type Got = number | Missing['reason'];

const isMainOf = (name: string, { tool, way }: Measurement) =>
  tool.name === name && tool.build !== 'dev' && way.option === undefined;

/** At the maximum of the whole traffic. */
export const maximumOf =
  (name: string, got: Got): Change =>
  (each) => {
    if (!isMainOf(name, each) || each.step !== 'whole traffic, maximum' || !each.figures) return;
    if (typeof got === 'string') return without(each, got);
    return { ...each, figures: { ...each.figures, perSecond: got } };
  };

/** The checkout alone, in ms. */
export const checkoutOf =
  (name: string, got: Got): Change =>
  (each) => {
    const isCheckout = each.step === 'alone, little traffic' && each.task.name === 'checkout';
    if (!isMainOf(name, each) || !isCheckout || !each.figures) return;
    if (typeof got === 'string') return without(each, got);
    const responseTimes = countsOf(Array.from({ length: 300 }, () => got * 1000));
    return { ...each, figures: { ...each.figures, responseTimes } };
  };

export const releaseOf =
  (name: string, version: string): Change =>
  (each) =>
    each.tool.name === name && each.tool.build !== 'dev'
      ? { ...each, tool: { ...each.tool, version } }
      : undefined;

/** Which part of the server was busy, and so limited a maximum. */
export const limitedBy =
  (name: string, what: 'app' | 'database' | 'connections'): Change =>
  (each) => {
    const machine = each.figures?.machine;
    if (!isMainOf(name, each) || !each.step.endsWith('maximum') || !machine) return;
    const busyCores = {
      ...{ ...machine.busyCores, server: what === 'app' ? 1 : 0.5 },
      database: what === 'database' ? 2 : 1,
    };
    const connections = { timesAsked: 10, averageInUse: 10, timesAllInUse: 10, timesWaitedFor: 10 };
    return {
      ...each,
      figures: { ...each.figures, machine: { ...machine, busyCores, connections } },
    };
  };

/** Where queries are counted, nothing is timed, so the records don't name a length. */
export const withMinWalWriteMs =
  (minWalWriteMs: number): Change =>
  (each) =>
    each.step === 'counting queries'
      ? undefined
      : { ...each, conditions: { ...each.conditions, minWalWriteMs } };
