/**
 * The rules that turn nights into medians, states and verdicts, as projects/benchmarks-page/results.md describes them
 * under "When a tool couldn't carry the load" and "When a tool counts as faster or slower". Whatever shows results takes
 * them from here, so that no page claims more than the nights show. It needs no packages.
 */

import {
  hasOwnServers,
  isSingleCall,
  isSlowCase,
  type Measurement,
  type Missing,
  type Run,
  TOOLS,
} from './results.ts';
import { bottleneckOf } from './tables.ts';

/** One night, named by the UTC day on which it began. */
export interface Night {
  readonly date: string;
  /** The name of its file. */
  readonly file: string;
  readonly run: Run;
}

export const NIGHTS_NEEDED = 7;
/** The night of the answer is the first of them. */
const NIGHTS_BACK = 14;
/** From four on, a median of seven is no number any more. */
const NIGHTS_TO_FAIL = 4;
/** Delays for longer than this, without a break, mean that a server didn't hold its load. */
const LONGEST_DELAY_MS = 2000;

/** With fewer answers, a night has no 95th percentile. */
export const ANSWERS_FOR_P95 = 200;

export type Kind =
  | 'responseTime'
  | 'responseTimeUnderLoad'
  | 'cpuTime'
  /** At the maximum of the whole traffic, it varies less than anywhere else. */
  | 'cpuTimeWholeTrafficMaximum'
  | 'maximumWholeTraffic'
  | 'maximumAlone';

export interface Limit {
  readonly percent: number;
  readonly atLeastMs?: number;
}

/**
 * From which difference on a tool counts as faster or slower. Each list holds from its first night until that of the next
 * one. Never change one that has been published: add another, or answers that somebody has cited would change.
 */
export const LIMITS: readonly {
  readonly from: string;
  /** For so many nights in a row, the figures have to be beyond the limit. */
  readonly nightsInARow: number;
  /** A kind that isn't named has no verdict. */
  readonly of: Readonly<Partial<Record<Kind, Limit>>>;
}[] = [
  {
    from: '2027-01-01',
    nightsInARow: 1,
    of: {
      responseTime: { percent: 15, atLeastMs: 0.3 },
      cpuTime: { percent: 30 },
      cpuTimeWholeTrafficMaximum: { percent: 20 },
      maximumWholeTraffic: { percent: 15 },
      maximumAlone: { percent: 30 },
    },
  },
];

const limitsOn = (date: string, limits: typeof LIMITS) => {
  const found = limits.findLast(({ from }) => from <= date);
  if (found === undefined) throw new Error(`No limits hold for the night of ${date}.`);
  return found;
};

/** Finds the measurement of one tool, in one way and under one set of conditions, in any night. */
export type Finder = (run: Run) => Measurement | undefined;

export const isReleased = ({ build }: Measurement['tool']): boolean => build !== 'dev';

/** Bun can change its speed in a minor version, Node and PostgreSQL only in a major one. */
const speedOf = (version: string) => {
  const [name, number = ''] = version.split(' ');
  return `${name} ${number
    .split('.')
    .slice(0, name === 'Bun' ? 2 : 1)
    .join('.')}`;
};

const surroundingsOf = ({ databaseContainer: { engine, network } }: Run) =>
  `${engine.split(' ')[0]}, ${network}`;

/** What we can change about a night so that no verdict from before stands. The counting of queries names no length of a write. */
const engineNetworkAndWalDelayOf = (run: Run) => {
  const timed = run.measurements.find(({ step }) => step !== 'counting queries');
  return `${surroundingsOf(run)}, ${timed?.conditions.minWalWriteMs}`;
};

/** The nights up to this date that had the same engine, network and delay as the newest one. The others can't stand beside it. */
function comparableWithNewest(nights: readonly Night[], date: string): Night[] {
  const [newest, ...others] = upTo(nights, date);
  if (newest === undefined) return [];
  const own = engineNetworkAndWalDelayOf(newest.run);
  return [newest, ...others.filter(({ run }) => engineNetworkAndWalDelayOf(run) === own)];
}

/** A request within the whole traffic doesn't have the shares in its own record. */
const sharesIn = ({ measurements }: Run) =>
  measurements.find(({ task }) => task.name === 'whole traffic' && task.shares)?.task.shares;

/** Nights belong into one median only if this is the same. An unreleased build can be another one every night. */
function seriesOf(run: Run, { task, tool, conditions, step }: Measurement): string {
  const { runtime, database, ...rest } = conditions;
  return JSON.stringify([
    ...[surroundingsOf(run), speedOf(runtime), speedOf(database), rest, step],
    ...[task, isReleased(tool) ? tool.version : 'not released'],
    step.startsWith('whole traffic') ? sharesIn(run) : undefined,
  ]);
}

/** The second one follows from the warm-up, and no record has it as its own reason. */
export type Reason = Missing['reason'] | 'its server did not run';

/** What a night says: figures, that the tool couldn't carry the load, or nothing about the tool. */
export interface Seen {
  readonly night: Night;
  readonly measurement?: Measurement;
  readonly countsAs: 'measured' | 'worst' | 'skipped';
  readonly reason?: Reason;
}

const WORST: readonly Reason[] = [
  'the tool failed',
  'ran out of memory',
  'stopped to leave memory for the others',
  'its server did not run',
  'above 80% of the maximum',
];
const FAILED: readonly Reason[] = [
  'the tool failed',
  'ran out of memory',
  'stopped to leave memory for the others',
  'its server did not run',
];

const serverOf = ({ tool, conditions }: Measurement, option: string | undefined) =>
  JSON.stringify([tool, conditions.runtime, option]);

/** What follows from all records of a night, worked out once, because each of them is asked for often. */
interface Findings {
  /** Servers that never started or ended in their warm-up. With failed requests, a server was still there. */
  readonly didNotRun: ReadonlySet<string>;
  /** Those that had a warm-up. All other ways are sent to the server of the main way. */
  readonly servers: ReadonlySet<string>;
  readonly failedTests: ReadonlySet<string>;
}
const findings = new WeakMap<Run, Findings>();

/** What all tools do under the same conditions. At 80% of its maximum, each has another number of requests. */
const placeOf = ({ task, conditions, step, load }: Measurement) =>
  JSON.stringify([
    ...[task, conditions, step],
    'shareOfMaximum' in load ? { shareOfMaximum: load.shareOfMaximum } : load,
  ]);

/** The slow queries, the memory and the cold starts have servers of their own, and the single calls a process without one. */
const isOfMainServer = (each: Measurement) =>
  !isSlowCase(each) &&
  !isSingleCall(each) &&
  !hasOwnServers(each) &&
  each.step !== 'counting queries' &&
  each.step !== 'warm-up';

function reasonOf(
  each: Measurement,
  { servers, didNotRun }: Pick<Findings, 'servers' | 'didNotRun'>,
): Reason | undefined {
  const reason = each.missing?.reason;
  if (!isOfMainServer(each) || (reason !== 'the tool failed' && reason !== 'not measured')) {
    return reason;
  }
  const own = serverOf(each, each.way.option);
  const server = servers.has(own) ? own : serverOf(each, undefined);
  return didNotRun.has(server) ? 'its server did not run' : reason;
}

function findingsIn(run: Run): Findings {
  const known = findings.get(run);
  if (known) return known;
  const warmUps = run.measurements.filter(({ step }) => step === 'warm-up');
  const nameOf = (each: Measurement) => serverOf(each, each.way.option);
  const ofServers = {
    servers: new Set(warmUps.map(nameOf)),
    didNotRun: new Set(
      warmUps
        .filter(
          ({ missing }) =>
            missing?.reason === 'ran out of memory' ||
            (missing?.reason === 'the tool failed' && !missing.failedRequests),
        )
        .map(nameOf),
    ),
  };
  const places = Map.groupBy(run.measurements, placeOf);
  const failedTests = [...places].flatMap(([place, all]) => {
    const reasons = all.map((each) => ({ each, reason: reasonOf(each, ofServers) }));
    const didItsTask = ({ each, reason }: (typeof reasons)[number]) =>
      each.figures || reason === 'above 80% of the maximum' || reason === 'wrong answers';
    const failed = new Set(
      reasons.flatMap(({ each: { tool }, reason }) =>
        reason && FAILED.includes(reason) && isReleased(tool) ? [tool.name] : [],
      ),
    );
    const isPgWrong = reasons.some(
      ({ each: { tool, way }, reason }) =>
        tool.name === 'pg' && way.role === 'main' && reason === 'wrong answers',
    );
    const isOfAll = TOOLS.every((tool) => failed.has(tool)) && !reasons.some(didItsTask);
    return isOfAll || isPgWrong ? [place] : [];
  });
  const found = { ...ofServers, failedTests: new Set(failedTests) };
  findings.set(run, found);
  return found;
}

/**
 * The test itself failed, and not a tool, where all three released tools failed, such as when no server started, or where
 * `pg` answered wrongly. If `pg` has no result there, a failure of both versions of Prisma is theirs.
 */
function seenIn(night: Night, measurement: Measurement | undefined): Seen {
  if (measurement === undefined) return { night, reason: 'not measured', countsAs: 'skipped' };
  const found = findingsIn(night.run);
  const reason = reasonOf(measurement, found);
  const isWorst = reason !== undefined && WORST.includes(reason);
  if (found.failedTests.has(placeOf(measurement)) && (measurement.figures || isWorst)) {
    return { night, measurement, reason: 'the test failed', countsAs: 'skipped' };
  }
  if (measurement.figures) return { night, measurement, countsAs: 'measured' };
  const shown = reason ?? 'not measured';
  return { night, measurement, reason: shown, countsAs: isWorst ? 'worst' : 'skipped' };
}

const isValid = ({ countsAs }: Seen) => countsAs !== 'skipped';

const daysBetween = (from: string, until: string) =>
  (Date.parse(until) - Date.parse(from)) / 86_400_000;

/** From the newest to the oldest. */
const upTo = (nights: readonly Night[], date: string) =>
  nights.filter((night) => night.date <= date).sort((a, b) => b.date.localeCompare(a.date));

/** All nights that an answer for this one may use, the newest first. */
export const lastTwoWeeks = (nights: readonly Night[], date: string): Night[] =>
  upTo(nights, date).filter((night) => daysBetween(night.date, date) < NIGHTS_BACK);

/** Of these, the nights that belong to the newest series. */
function seriesUpTo(nights: readonly Night[], date: string, find: Finder): Seen[] {
  const all = lastTwoWeeks(comparableWithNewest(nights, date), date).map((night) =>
    seenIn(night, find(night.run)),
  );
  // The version of a build that couldn't be installed may not be known.
  const isKnown = ({ measurement }: Seen) => measurement && measurement.tool.version !== 'unknown';
  const newest = all.find(isKnown);
  if (!newest?.measurement) return all.filter(({ measurement }) => measurement);
  const series = seriesOf(newest.night.run, newest.measurement);
  const belongs = ({ night, measurement, ...each }: Seen) =>
    !measurement ||
    !isKnown({ night, measurement, ...each }) ||
    seriesOf(night.run, measurement) === series;
  // A night without any measurement of the tool says nothing about the time before the series began.
  const first = all.findLastIndex((each) => isKnown(each) && belongs(each));
  return all.slice(0, first + 1).filter(belongs);
}

function untilEnough<T>(all: readonly T[], counts: (each: T) => boolean): T[] {
  let valid = 0;
  return all.filter((each) => valid < NIGHTS_NEEDED && (counts(each) ? ++valid > 0 : true));
}

/** The last seven valid nights of a tool, with those between them that say nothing. */
export const lastNightsOf = (nights: readonly Night[], date: string, find: Finder): Seen[] =>
  untilEnough(seriesUpTo(nights, date, find), isValid);

/**
 * The same for the highest memory. If the server ended in this step, it may have needed more than it had. If only requests
 * failed, that says nothing about the memory.
 */
export const lastNightsOfMemory = (nights: readonly Night[], date: string, find: Finder): Seen[] =>
  untilEnough(
    seriesUpTo(nights, date, find).map((each) =>
      each.reason === 'the tool failed' && each.measurement?.missing?.failedRequests
        ? { ...each, countsAs: 'skipped' as const }
        : each,
    ),
    isValid,
  );

/** The newest night that counts, if it is an older one than that of the answer. */
export const newestValidOf = (seen: readonly Seen[]): string | undefined =>
  seen.find(isValid)?.night.date;

/** Takes a figure out of a measurement. */
export interface Figure {
  readonly better: 'lower' | 'higher';
  of(measurement: Measurement): number | undefined;
}

/**
 * The median of the valid nights. Those on which the tool couldn't carry the load stand behind all others. It is none if
 * one of them is in the middle.
 */
export function medianOf(seen: readonly Seen[], { better, of }: Figure): number | undefined {
  const sign = better === 'lower' ? 1 : -1;
  const costs = seen
    .filter(isValid)
    .map(({ countsAs, measurement }) =>
      countsAs === 'worst' || !measurement ? Infinity : (of(measurement) ?? Number.NaN) * sign,
    )
    .filter((each) => !Number.isNaN(each))
    .sort((a, b) => (a === b ? 0 : a - b));
  const middle = [costs[(costs.length - 1) >> 1], costs[costs.length >> 1]];
  const median = ((middle[0] ?? Infinity) + (middle[1] ?? Infinity)) / 2;
  return Number.isFinite(median) ? median * sign : undefined;
}

export interface Spread {
  readonly median: number;
  /** Of the nights with a number. */
  readonly lowestNight: number;
  readonly highestNight: number;
}

const numbersOf = (seen: readonly Seen[], { of }: Figure): number[] =>
  seen.flatMap(({ countsAs, measurement }) => {
    const value = countsAs === 'measured' && measurement ? of(measurement) : undefined;
    return value === undefined || Number.isNaN(value) ? [] : [value];
  });

export function spreadOf(seen: readonly Seen[], figure: Figure): Spread | undefined {
  const median = medianOf(seen, figure);
  const numbers = numbersOf(seen, figure);
  if (median === undefined || numbers.length === 0) return undefined;
  return { median, lowestNight: Math.min(...numbers), highestNight: Math.max(...numbers) };
}

export type State =
  | 'measured'
  | 'its server does not run'
  | 'fails at this load'
  | 'above 80% of its maximum'
  /** Some nights were too much for it, and too few for one of the two above. */
  | 'no median'
  /** No night says anything about it. */
  | 'no result';

const countOf = (seen: readonly Seen[], ...reasons: Reason[]) =>
  seen.filter(({ reason }) => reason && reasons.includes(reason)).length;

/** A tool has a median if fewer than half of its valid nights were too much for it. */
export function stateOf(seen: readonly Seen[]): State {
  const valid = seen.filter(isValid);
  const worst = valid.filter(({ countsAs }) => countsAs === 'worst');
  if (valid.length === 0) return 'no result';
  if (worst.length * 2 < valid.length) return 'measured';
  if (countOf(seen, 'its server did not run') >= NIGHTS_TO_FAIL) return 'its server does not run';
  if (countOf(seen, ...FAILED) >= NIGHTS_TO_FAIL) return 'fails at this load';
  if (countOf(seen, 'above 80% of the maximum') >= NIGHTS_TO_FAIL) {
    return 'above 80% of its maximum';
  }
  return 'no median';
}

export interface NightCounts {
  readonly valid: number;
  readonly of: number;
  readonly withoutFigure: readonly {
    readonly reason: Reason;
    readonly nights: number;
    readonly countsAs: 'worst' | 'skipped';
  }[];
}

export function nightCountsOf(seen: readonly Seen[]): NightCounts {
  const reasons = Map.groupBy(
    seen.filter(({ countsAs }) => countsAs !== 'measured'),
    ({ reason }) => reason ?? 'not measured',
  );
  return {
    ...{ valid: seen.filter(isValid).length, of: NIGHTS_NEEDED },
    withoutFigure: [...reasons].map(([reason, all]) => ({
      ...{ reason, nights: all.length },
      countsAs: all[0]?.countsAs === 'worst' ? 'worst' : 'skipped',
    })),
  };
}

/** On how many valid nights the server held its load. Near the maximum, this says more than a time. */
export const nightsHeld = (seen: readonly Seen[]): number =>
  seen.filter(
    ({ countsAs, measurement }) =>
      countsAs === 'measured' &&
      !measurement?.figures?.pauses?.each.some(({ lengthMs }) => lengthMs > LONGEST_DELAY_MS),
  ).length;

export type LimitedBy = 'app' | 'database' | 'connections' | 'unknown';

/** What limited a maximum: what most of the measured nights name. */
export function limitedByOf(seen: readonly Seen[]): LimitedBy {
  const measured = seen.filter(({ countsAs }) => countsAs === 'measured');
  const named = Map.groupBy(measured, ({ measurement }) =>
    bottleneckOf(measurement?.figures?.machine),
  );
  const most = [...named].find(([, all]) => all.length * 2 > measured.length)?.[0];
  return most === 'app' || most === 'database' || most === 'connections' ? most : 'unknown';
}

/** If the app wasn't what limited it, the tool could answer more with another database. */
export const isAtLeast = (limitedBy: LimitedBy): boolean => limitedBy !== 'app';

/**
 * Which of two tools the ratio of their maxima flatters: the one whose rival could answer more than was measured. Nothing
 * if the app limited both.
 */
export function flatteredBy(of: LimitedBy, other: LimitedBy): 'of' | 'with' | 'either' | undefined {
  if (isAtLeast(of)) return isAtLeast(other) ? 'either' : 'with';
  return isAtLeast(other) ? 'of' : undefined;
}

export interface Sides {
  readonly of: Finder;
  readonly with: Finder;
}

export type Result =
  | 'clear difference'
  | 'no clear difference'
  | 'too few nights'
  | 'no verdict on this kind of figure'
  | 'no figure';

/** Which of the two is better. */
export type Side = 'of' | 'with';

export interface Verdict {
  readonly result: Result;
  /** Of the nights that are valid for both. */
  readonly medians: { readonly of: number | undefined; readonly with: number | undefined };
  readonly nights: number;
  readonly better?: Side;
  /** The larger median divided by the smaller one. Only with one of the first two results. */
  readonly ratio?: number;
  /** The same of single nights. Below 1 if the order of the two was the other one. */
  readonly lowestRatio?: number;
  readonly highestRatio?: number;
  readonly limit?: Limit;
  readonly because?: { readonly side: Side; readonly state: State; readonly nights: number };
  /** The nights that were compared, for what limited the two maxima. */
  readonly seen: { readonly of: readonly Seen[]; readonly with: readonly Seen[] };
}

/** What the figures of one night and the six before say, without regard to other nights. */
function verdictOfNight(
  nights: readonly Night[],
  date: string,
  sides: Sides,
  kind: Kind,
  figure: Figure,
  limit: Limit | undefined,
): Verdict & { readonly isBeyond: boolean } {
  const others = new Map(seriesUpTo(nights, date, sides.with).map((each) => [each.night, each]));
  const pairs = seriesUpTo(nights, date, sides.of)
    .flatMap((of) => {
      const other = others.get(of.night);
      return other && isValid(of) && isValid(other) ? [{ of, with: other }] : [];
    })
    .slice(0, NIGHTS_NEEDED);
  const seen = { of: pairs.map(({ of }) => of), with: pairs.map((each) => each.with) };
  for (const { measurement } of [...seen.of, ...seen.with]) {
    if (measurement && !isReleased(measurement.tool)) {
      throw new Error(`An unreleased build gets no verdict, also not on its ${kind}.`);
    }
  }
  const medians = { of: medianOf(seen.of, figure), with: medianOf(seen.with, figure) };
  const about = { medians, seen, nights: pairs.length, ...(limit && { limit }), isBeyond: false };
  if (limit === undefined) return { ...about, result: 'no verdict on this kind of figure' };
  const without = (['of', 'with'] as const).find((side) => medians[side] === undefined);
  if (medians.of === undefined || medians.with === undefined) {
    if (pairs.length === 0 || without === undefined) return { ...about, result: 'too few nights' };
    const worst = seen[without].filter(({ countsAs }) => countsAs === 'worst').length;
    // Such as after a release that failed on its first night. That says nothing about the nights to come.
    if (pairs.length < NIGHTS_NEEDED && worst < NIGHTS_TO_FAIL) {
      return { ...about, result: 'too few nights' };
    }
    const because = { side: without, state: stateOf(seen[without]), nights: worst };
    return { ...about, result: 'no figure', because };
  }
  if (pairs.length < NIGHTS_NEEDED) return { ...about, result: 'too few nights' };

  const better: Side = medians.of < medians.with === (figure.better === 'lower') ? 'of' : 'with';
  const worse = better === 'of' ? 'with' : 'of';
  const ratioOf = (one: Record<Side, number>) =>
    figure.better === 'lower' ? one[worse] / one[better] : one[better] / one[worse];
  const both = { of: medians.of, with: medians.with };
  const ratio = ratioOf(both);
  const single = pairs.flatMap((pair) => {
    const [of] = numbersOf([pair.of], figure);
    const [other] = numbersOf([pair.with], figure);
    return of === undefined || other === undefined ? [] : [ratioOf({ of, with: other })];
  });
  const isBeyond =
    ratio > 1 + limit.percent / 100 && Math.abs(both.of - both.with) > (limit.atLeastMs ?? 0);
  return {
    ...about,
    ...{ result: isBeyond ? 'clear difference' : 'no clear difference', isBeyond, better, ratio },
    ...{ lowestRatio: Math.min(...single), highestRatio: Math.max(...single) },
  };
}

/** Compares two tools, or two ways of one, by the last seven nights that are valid for both. */
export function verdictOn(
  nights: readonly Night[],
  date: string,
  sides: Sides,
  kind: Kind,
  figure: Figure,
  limits: typeof LIMITS = LIMITS,
): Verdict {
  const { of, nightsInARow } = limitsOn(date, limits);
  const on = (night: string) => verdictOfNight(nights, night, sides, kind, figure, of[kind]);
  const { isBeyond, ...newest } = on(date);
  if (!isBeyond) return newest;
  const seriesIn = ({ run }: Night) =>
    [sides.of, sides.with].map((find) => {
      const measurement = find(run);
      return measurement && seriesOf(run, measurement);
    });
  const [first] = newest.seen.of;
  const series = first && seriesIn(first.night).join();
  // The night of the answer is the first in the row.
  let row = 1;
  for (const night of upTo(nights, date)) {
    if (row >= nightsInARow) break;
    const isOfBoth = [sides.of, sides.with].every((find) =>
      isValid(seenIn(night, find(night.run))),
    );
    if (night === first?.night || !isOfBoth || seriesIn(night).join() !== series) continue;
    const before = on(night.date);
    if (before.result === 'no figure') continue;
    if (before.result === 'too few nights') break;
    if (!before.isBeyond || before.better !== newest.better) {
      return { ...newest, result: 'no clear difference' };
    }
    row++;
  }
  if (row >= nightsInARow) return newest;
  const { better: _, ratio: __, lowestRatio: ___, highestRatio: ____, ...rest } = newest;
  return { ...rest, result: 'too few nights' };
}

export interface LastVerdict {
  readonly date: string;
  readonly verdict: Verdict;
}

/**
 * The newest verdict from before, which stands until there is a new one, such as after a release. Each night counts with
 * the versions and the limits that it had. It doesn't stand once we changed a condition of ours.
 */
export function lastVerdictBefore(
  nights: readonly Night[],
  date: string,
  ...how: [sides: Sides, kind: Kind, figure: Figure, limits?: typeof LIMITS]
): LastVerdict | undefined {
  const same = comparableWithNewest(nights, date);
  for (const night of same) {
    if (night.date === date) continue;
    const verdict = verdictOn(same, night.date, ...how);
    if (verdict.ratio !== undefined) return { date: night.date, verdict };
  }
  return undefined;
}
