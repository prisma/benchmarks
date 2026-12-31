import { setTimeout } from 'node:timers/promises';
import type pg from 'pg';
import { shuffled } from '../tools.ts';
import type { Problem } from './answers.ts';
import { type Client, REQUEST_TIMEOUT_SECONDS, type ShopServer, ToolFailed } from './clients.ts';
import { countsOf } from './counts.ts';
import type { FreshDatabase, MeasuredDatabase, Size } from './database.ts';
import { type LoadResult, send } from './load.ts';
import { measureRoundTrip } from './network.ts';
import { DELAY_THRESHOLD_MS, pausesOf } from './pauses.ts';
import type { FailedRequests, Figures, Measurement, Missing, Step } from './results.ts';
import { type Load, REQUESTS, type RequestKind, randomOf, trafficOf } from './traffic.ts';
import { coreBusyMs, cpuReaderOf, highestMemoryOf, isRunning, stolenMs } from './usage.ts';

export const SERVER_MEMORY_GB = 2;
/** The default of all three tools. */
const CONNECTIONS = 10;
/** Enough that the server always has a request waiting. */
const AS_MANY_AS_POSSIBLE = { atOnce: 32 };
const HIGHEST_SHARE_OF_MAXIMUM = 0.8;
/** If more fail, the answers that did arrive would flatter the tool. */
const HIGHEST_SHARE_OF_FAILED = 0.01;
const COURSE_EVERY_MS = 5000;
const POOL_EVERY_MS = 100;

/**
 * Raise the version when the results before and after can't be compared, also when a request gets a new
 * version. Other requests or shares alone don't need it, because those are stored.
 */
const WHOLE_TRAFFIC = { name: 'whole traffic', version: 2 };

export function missingAfter(error: unknown): Missing {
  const details = error instanceof Error ? error.message : String(error);
  if (!(error instanceof ToolFailed)) return { reason: 'the test failed', details };
  return {
    reason: 'the tool failed',
    details,
    ...(error.failedRequests && { failedRequests: error.failedRequests }),
  };
}

type Failures = Pick<LoadResult, 'kind' | 'failedKinds' | 'firstFailure'>;

function countFailed(
  { kind, failedKinds, firstFailure }: Failures,
  wanted?: number,
): FailedRequests {
  const count = (kinds: number[]) =>
    wanted === undefined ? kinds.length : kinds.filter((each) => each === wanted).length;
  const failed = count(failedKinds);
  return { failed, sent: failed + count(kind), firstFailure };
}

/** How many requests failed, of all or of one kind, or nothing if none did. Throws if more than 1% did. */
export function requireFewFailed(result: Failures, wanted?: number): FailedRequests | undefined {
  const requests = countFailed(result, wanted);
  const { failed, sent, firstFailure } = requests;
  if (failed > sent * HIGHEST_SHARE_OF_FAILED) {
    const message = `${failed} of ${sent} requests failed. The first: ${firstFailure}`;
    throw new TooManyFailed(message, requests, result);
  }
  return failed > 0 ? requests : undefined;
}

class TooManyFailed extends ToolFailed {
  readonly result: Failures;
  constructor(message: string, requests: FailedRequests, result: Failures) {
    super(message, requests);
    this.result = result;
  }
}

/**
 * If too many requests of the whole traffic failed, no kind of request gets figures in this step. This is
 * the reason for one kind, with the number of its own failures.
 */
export function missingForKind(error: unknown, kind: number): Missing {
  const missing = missingAfter(error);
  if (!(error instanceof TooManyFailed)) return missing;
  const failedRequests = countFailed(error.result, kind);
  const { failed, sent } = failedRequests;
  const details = `Too many requests of the whole traffic failed, but only ${failed} of ${sent} of this kind. ${missing.details}`;
  return {
    ...missing,
    details: failed > sent * HIGHEST_SHARE_OF_FAILED ? missing.details : details,
    failedRequests,
  };
}

/** The size of the shop, and how many seconds the steps take. */
export interface Plan {
  readonly size: Size;
  readonly warmUpSeconds: number;
  readonly maximumSeconds: number;
  readonly trafficSeconds: number;
  readonly aloneSeconds: number;
}

interface PlannedStep {
  readonly step: Step;
  readonly requests: readonly RequestKind[];
  /** A fixed load, or a share of the maximum that this server reached earlier with the whole traffic. */
  readonly load: Load | { readonly shareOfMaximum: number };
  readonly seconds: number;
  readonly roundTripMs: number;
}

export function stepsOf(plan: Plan): PlannedStep[] {
  const whole = { requests: REQUESTS.filter(({ share }) => share > 0), roundTripMs: 1 };
  const alone = () =>
    shuffled(REQUESTS).map((request) => ({ requests: [request], roundTripMs: 1 }));
  const maximum = { load: AS_MANY_AS_POSSIBLE, seconds: plan.maximumSeconds };
  return [
    { ...whole, step: 'warm-up', load: AS_MANY_AS_POSSIBLE, seconds: plan.warmUpSeconds },
    // Before the single requests, so that the highest memory is that of the whole traffic.
    { ...whole, step: 'whole traffic, maximum', ...maximum },
    { ...whole, step: 'whole traffic, maximum', ...maximum, roundTripMs: 5 },
    ...alone().map((one) => ({ ...one, step: 'alone, maximum' as const, ...maximum })),
    ...[100, 200, 400].map((perSecond) => ({
      ...{
        ...whole,
        step: 'whole traffic' as const,
        load: { perSecond },
        seconds: plan.trafficSeconds,
      },
    })),
    {
      ...{ ...whole, step: 'whole traffic', seconds: plan.trafficSeconds },
      load: { shareOfMaximum: HIGHEST_SHARE_OF_MAXIMUM },
    },
    ...alone().map((one) => ({
      ...{ ...one, step: 'alone, little traffic' as const, load: { perSecond: 10 } },
      seconds: plan.aloneSeconds,
    })),
  ];
}

type Description = Omit<Measurement, 'start' | 'figures' | 'missing'>;

/** What each measurement of a step is about: a request alone, or the whole traffic and each request within it. */
function describe(
  { step, requests, seconds, roundTripMs }: PlannedStep,
  load: Measurement['load'],
  { tool, runtime }: Client,
  { size: { name: shop, customers, ordersPerCustomer, products, reviewsPerProduct } }: Plan,
  database: string,
): [Description, ...Description[]] {
  const { name, version, build, commit, code } = tool;
  const rest = {
    way: { role: 'main', code } as const,
    tool: { name, version, ...(build && { build }), ...(commit && { commit }) },
    conditions: {
      ...{ runtime, database, roundTripMs, indexes: 'those of the shop' as const },
      shop: { name: shop, customers, ordersPerCustomer, products, reviewsPerProduct },
      ...{ connections: CONNECTIONS, serverCores: 1, serverMemoryGb: SERVER_MEMORY_GB },
      requestTimeoutSeconds: REQUEST_TIMEOUT_SECONDS,
    },
    ...{ step, load, seconds },
  };
  const single = requests.map((each) => ({
    task: { name: each.name, version: each.version },
    ...rest,
  }));
  const [only] = single;
  if (only !== undefined && step.startsWith('alone')) return [only];
  const shares = Object.fromEntries(requests.map((each) => [each.name, each.share]));
  const whole = { task: { ...WHOLE_TRAFFIC, shares }, ...rest };
  return step === 'warm-up' ? [whole] : [whole, ...single];
}

const loadOf = ({ load }: PlannedStep, maximum: number | undefined): Measurement['load'] =>
  'shareOfMaximum' in load && maximum !== undefined
    ? { ...load, perSecond: Math.round(maximum * load.shareOfMaximum) }
    : load;

/** The time in ms that PostgreSQL has spent on the statements of this database since the last reset. */
async function statementTime(database: pg.Client): Promise<number> {
  const { rows } = await database.query(
    `select coalesce(sum(total_plan_time + total_exec_time), 0) ms from pg_stat_statements
     where dbid = (select oid from pg_database where datname = current_database())`,
  );
  return rows[0].ms;
}

async function trackStatements(database: pg.Client, track: 'top' | 'none'): Promise<void> {
  await database.query(`alter system set pg_stat_statements.track = '${track}'`);
  await database.query('select pg_reload_conf()');
  // The other connections hear of it a moment later.
  await database.query('select pg_sleep(0.1)');
}

const usedUpError = (what: string, all: number) =>
  new Error(
    `The benchmark ran out of ${what}: all ${all} have been used. Raise their number in scripts/shop/measure.ts.`,
  );

interface MeasureStepsOptions {
  readonly client: Client;
  readonly shop: ShopServer;
  readonly fresh: FreshDatabase;
  readonly database: MeasuredDatabase;
  /** The path of the load generator, and the core on which it runs. */
  readonly generator: string;
  readonly loadCore: number;
  readonly plan: Plan;
  /** The id of the run, from which the random traffic follows. */
  readonly id: string;
}

export async function measureSteps(setting: MeasureStepsOptions): Promise<Measurement[]> {
  const { client, shop, fresh, database, generator, loadCore, plan, id } = setting;
  if (!isRunning(shop.pid)) throw new ToolFailed(await shop.howItEnded());
  await fresh.database.query('create extension pg_stat_statements');
  await trackStatements(fresh.database, 'none');
  await fresh.database.query('checkpoint');
  const readServer = cpuReaderOf(shop.pid);
  const readDatabase = cpuReaderOf(database.pid);
  const { size } = plan;
  let carts = 0;
  let packed = 0;
  const stock = {
    size,
    nextCart() {
      if (carts === size.cartsToCheckOut) throw usedUpError('carts', size.cartsToCheckOut);
      return ++carts;
    },
    useOpenOrder() {
      if (packed === size.openOrders) throw usedUpError('open orders', size.openOrders);
      packed++;
    },
  };

  /** Sends the traffic of a step, and returns the figures of its first measurement, and all answers. */
  async function measure(planned: PlannedStep, load: Load): Promise<[Figures, LoadResult]> {
    const { step, requests, seconds, roundTripMs } = planned;
    // Else a tool would leave the more work to its next step, the more orders it has changed in earlier ones.
    await fresh.database.query('vacuum');
    database.network.setRoundTrip(roundTripMs);
    const withStatements = step === 'alone, little traffic';
    if (withStatements) await trackStatements(fresh.database, 'top');
    const before = await measureRoundTrip(fresh.database);
    if (withStatements) await fresh.database.query('select pg_stat_statements_reset()');

    const read = () => ({
      ...{ at: Date.now(), server: readServer(), database: readDatabase() },
      ...{ own: process.cpuUsage(), stolen: stolenMs(), onLoadCore: coreBusyMs(loadCore) },
    });
    const course = [read()];
    const timer = setInterval(() => {
      // Nothing can be read from a server that has ended. The check after `send` reports it.
      if (isRunning(shop.pid)) course.push(read());
    }, COURSE_EVERY_MS);
    // Every client gets the same requests at the same moments.
    const random = randomOf(
      [id, step, JSON.stringify(load), roundTripMs, ...requests.map(({ name }) => name)].join(),
    );
    const traffic = trafficOf(requests, load, seconds, stock, random);
    const states = step.endsWith('maximum') ? watchPool(shop) : undefined;
    const stopWatching = () => {
      clearInterval(timer);
      states?.stop();
    };
    const sent = await send(generator, [loadCore], shop.url, traffic, load, seconds).finally(() =>
      stopWatching(),
    );
    if (!isRunning(shop.pid)) throw new ToolFailed(await shop.howItEnded());
    const failedRequests = requireFewFailed(sent);
    const connections = await states?.counts();
    const [first, last] = [course[0] ?? read(), read()];

    const databaseMs = withStatements ? await statementTime(fresh.database) : undefined;
    if (databaseMs === 0)
      throw new Error('PostgreSQL recorded no statement in this step, so its time is not known.');
    if (withStatements) await trackStatements(fresh.database, 'none');
    const after = await measureRoundTrip(fresh.database);
    const answers = sent.end.length;
    if (answers === 0) throw new Error('No request was sent.');

    // The time between the readings would include the start of the load generator.
    const passed = msUnderWay(sent);
    const own = process.cpuUsage(first.own);
    const figures: Figures = {
      perSecond: (answers * 1000) / passed,
      ...(failedRequests && { failedRequests }),
      cpuMsPerRequest: (last.server - first.server) / answers,
      ...(databaseMs !== undefined && { databaseMsPerRequest: databaseMs / answers }),
      ...lateOf(sent, load),
      machine: {
        busyCores: {
          server: (last.server - first.server) / passed,
          database: (last.database - first.database) / passed,
          loadGenerator: (sent.generatorCpuMs + (own.user + own.system) / 1000) / passed,
          onLoadCore: (last.onLoadCore - first.onLoadCore) / passed,
        },
        stolenCores: (last.stolen - first.stolen) / passed,
        ...(connections && { connections }),
        measuredRoundTripMs: [before, after],
      },
    };
    if (step === 'warm-up') {
      return [{ ...figures, cpuOverTime: cpuOverTimeOf(course, sent) }, sent];
    }
    return [
      {
        ...figures,
        responseTimes: responseTimesOf(sent),
        ...(!step.startsWith('alone') && {
          pauses: { delayThresholdMs: DELAY_THRESHOLD_MS, each: pausesOf(sent) },
        }),
        ...(step === 'whole traffic, maximum' && { highestMemoryMb: highestMemoryOf(shop.pid) }),
      },
      sent,
    ];
  }

  const measurements: Measurement[] = [];
  let maximum: number | undefined;
  for (const planned of stepsOf(plan)) {
    const load = loadOf(planned, maximum);
    const [whole, ...within] = describe(planned, load, client, plan, database.version);
    const skip = (missing: Missing) =>
      measurements.push(...[whole, ...within].map((each) => ({ ...each, missing })));
    const isIdle = await waitUntilIdle(shop);
    if (!isRunning(shop.pid)) {
      skip({ reason: 'not measured', details: 'The server had ended in an earlier step.' });
      continue;
    }
    if (!isIdle) {
      skip({
        reason: 'not measured',
        details: 'The server was still busy with the requests of an earlier step.',
      });
      continue;
    }
    if (!isKnown(load)) {
      skip({
        reason: 'not measured',
        details: 'The maximum is not known, so neither is 80% of it.',
      });
      continue;
    }
    if (isAboveLimit(load, maximum)) {
      const details = `The maximum was ${Math.round(maximum ?? 0)} requests per second.`;
      skip({ reason: 'above 80% of the maximum', details });
      continue;
    }
    const start = new Date().toISOString();
    try {
      const [figures, sent] = await measure(planned, load);
      if (planned.step === 'whole traffic, maximum' && planned.roundTripMs === 1) {
        maximum = figures.perSecond;
      }
      measurements.push({ ...whole, start, figures });
      for (const [kind, each] of within.entries()) {
        measurements.push({
          ...each,
          start,
          ...figuresOfKind(sent, kind, load, figures.perSecond),
        });
      }
    } catch (error) {
      const missing = missingAfter(error);
      console.error(
        `  ${whole.task.name}, ${planned.step}, ${JSON.stringify(load)}: ${missing.details}`,
      );
      measurements.push({ ...whole, start, missing });
      for (const [kind, each] of within.entries()) {
        measurements.push({ ...each, start, missing: missingForKind(error, kind) });
      }
    }
  }
  return measurements;
}

/** For our own question about the connections: only the requests of the shop decide whether a tool failed. */
function ignoreToolFailed(error: unknown): undefined {
  if (!(error instanceof ToolFailed)) throw error;
}

/**
 * Waits until the server has no more work with the database, and returns whether that came. After a step with
 * more requests than it could answer, it goes on with those that nobody waits for any more, and the next step
 * would be measured beside them.
 */
export async function waitUntilIdle(
  shop: Pick<ShopServer, 'ask'>,
  { seconds = 60, everyMs = 50 } = {},
): Promise<boolean> {
  const end = Date.now() + seconds * 1000;
  let timesIdle = 0;
  while (Date.now() < end) {
    const reply = await shop.ask('GET', '/pool').catch(ignoreToolFailed);
    const state = reply?.body as { inUse: number; waiting: number } | null | undefined;
    const isBusy = reply === undefined || (state && state.inUse + state.waiting > 0);
    timesIdle = isBusy ? 0 : timesIdle + 1;
    // One request may be between two queries.
    if (timesIdle === 5) return true;
    await setTimeout(everyMs);
  }
  return false;
}

/** Asks the server again and again how many of its connections are in use, until it is stopped. */
function watchPool(shop: ShopServer) {
  const stopped = new AbortController();
  const counts = { timesAsked: 0, timesAllInUse: 0, timesWaitedFor: 0 };
  let sum = 0;
  const watching = (async () => {
    while (!stopped.signal.aborted) {
      await setTimeout(POOL_EVERY_MS);
      const reply = await shop.ask('GET', '/pool').catch(ignoreToolFailed);
      if (reply === undefined) continue;
      const { body } = reply;
      if (body === null)
        throw new Error(
          'The number of connections in use is not known, because the app must have exactly one pool of `pg`, and has none or several.',
        );
      const { inUse, waiting } = body as { inUse: number; waiting: number };
      counts.timesAsked++;
      sum += inUse;
      if (inUse >= CONNECTIONS) counts.timesAllInUse++;
      if (waiting > 0) counts.timesWaitedFor++;
    }
  })();
  // `counts` awaits it and reports the error. Until then, nothing would handle it.
  watching.catch(() => {});
  return {
    stop: () => stopped.abort(),
    async counts() {
      await watching;
      return counts.timesAsked > 0
        ? { ...counts, averageInUse: sum / counts.timesAsked }
        : undefined;
    },
  };
}

const isKnown = (load: Measurement['load']): load is Load =>
  'atOnce' in load || load.perSecond !== undefined;

const isAboveLimit = (load: Measurement['load'], maximum = Number.POSITIVE_INFINITY) =>
  !('shareOfMaximum' in load) &&
  'perSecond' in load &&
  load.perSecond !== undefined &&
  load.perSecond > maximum * HIGHEST_SHARE_OF_MAXIMUM;

const responseTimesOf = ({ due, end }: Pick<LoadResult, 'due' | 'end'>) =>
  countsOf(end.map((at, i) => at - (due[i] ?? 0)));

/** How late the requests were sent, if they were due at a certain moment. */
const lateOf = ({ due, sent }: Pick<LoadResult, 'due' | 'sent'>, load: Load) =>
  'perSecond' in load && { sendDelays: countsOf(sent.map((at, i) => at - (due[i] ?? 0))) };

/** From the first request until the last answer. */
function msUnderWay({ sent, end }: Pick<LoadResult, 'sent' | 'end'>): number {
  const from = sent.reduce((a, b) => Math.min(a, b), Number.POSITIVE_INFINITY);
  const to = end.reduce((a, b) => Math.max(a, b), 0);
  return (to - from) / 1000;
}

function figuresOfKind(
  sent: LoadResult,
  kind: number,
  load: Load,
  allPerSecond: number,
): Pick<Measurement, 'figures' | 'missing'> {
  try {
    const failedRequests = requireFewFailed(sent, kind);
    const some = onlyKind(sent, kind);
    const perSecond = (allPerSecond * some.end.length) / sent.end.length;
    return {
      figures: {
        ...{ perSecond, ...(failedRequests && { failedRequests }), ...lateOf(some, load) },
        responseTimes: responseTimesOf(some),
      },
    };
  } catch (error) {
    return { missing: missingAfter(error) };
  }
}

function onlyKind({ kind, due, sent, end }: LoadResult, wanted: number) {
  const isWanted = (_: number, i: number) => kind[i] === wanted;
  return { due: due.filter(isWanted), sent: sent.filter(isWanted), end: end.filter(isWanted) };
}

/** The CPU time for each request between two readings, up to the last full interval. */
export function cpuOverTimeOf(
  readings: readonly { readonly at: number; readonly server: number }[],
  { start, end }: Pick<LoadResult, 'start' | 'end'>,
): NonNullable<Figures['cpuOverTime']> {
  return readings.slice(1).flatMap(({ at, server }, i) => {
    const previous = readings[i];
    if (previous === undefined) return [];
    const answers = end.filter((us) => {
      const moment = start + us / 1000;
      return moment >= previous.at && moment < at;
    }).length;
    const second = Math.round((at - start) / 1000);
    return answers > 0 ? [{ second, cpuMsPerRequest: (server - previous.server) / answers }] : [];
  });
}

/** What a server that couldn't be measured at all leaves behind. */
export const measurementsWithoutFigures = (
  client: Client,
  plan: Plan,
  database: string,
  missing: Missing,
): Measurement[] =>
  stepsOf(plan).flatMap((planned) =>
    describe(planned, loadOf(planned, undefined), client, plan, database).map((each) => ({
      ...each,
      missing,
    })),
  );

/** Takes the figures from every request that wasn't answered rightly, and from the whole traffic. */
export function withoutWrongFigures(
  measurements: readonly Measurement[],
  problems: readonly Problem[],
): Measurement[] {
  const missing = new Map<string, Missing>();
  // An answer that didn't come also leaves wrong rows behind, so what failed says more than what is wrong.
  const failed = problems.filter(({ reason }) => reason === 'the tool failed');
  const wrong = problems.filter(({ reason }) => reason === 'wrong answers');
  for (const { answerName, reason, details } of [...failed, ...wrong]) {
    const found = REQUESTS.filter(({ answerNames }) => answerNames.test(answerName));
    // A problem that belongs to no request may concern them all.
    const concerned = found.length > 0 ? found : REQUESTS;
    const whole = concerned.some(({ share }) => share > 0) ? [WHOLE_TRAFFIC] : [];
    for (const { name } of [...whole, ...concerned]) {
      if (!missing.has(name)) missing.set(name, { reason, details });
    }
  }
  return measurements.map((each) => {
    const problem = missing.get(each.task.name);
    if (problem === undefined) return each;
    const { figures: _figures, missing: _missing, ...about } = each;
    return { ...about, missing: problem };
  });
}
