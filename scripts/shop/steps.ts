import { setTimeout } from 'node:timers/promises';
import type pg from 'pg';
import { shuffled } from '../tools.ts';
import type { Problem } from './answers.ts';
import { type Client, REQUEST_LIMIT_SECONDS, type ShopServer, ToolFailed } from './clients.ts';
import { countsOf } from './counts.ts';
import type { FreshDatabase, MeasuredDatabase } from './database.ts';
import { type Sent, send } from './load.ts';
import { measureRoundTrip } from './network.ts';
import { DELAYED_BY_MS, pausesOf } from './pauses.ts';
import type { Failed, Figures, Measurement, Missing, Step } from './results.ts';
import { type Load, REQUESTS, randomOf, type ShopRequest, trafficOf } from './traffic.ts';
import { cpuReaderOf, highestMemoryOf, isRunning, stolenMs } from './usage.ts';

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
const SERVER_ENDED = `The server ended during this step, maybe because it needed more than ${SERVER_MEMORY_GB} GB of memory.`;

/** Changes when what the whole traffic means changes other than by its requests and shares, which are stored. */
const WHOLE_TRAFFIC = { name: 'whole traffic', version: 1 };

/** Why there are no figures after this error. */
export function missingAfter(error: unknown): Missing {
  const details = error instanceof Error ? error.message : String(error);
  if (!(error instanceof ToolFailed)) return { reason: 'the test failed', details };
  return { reason: 'the tool failed', details, ...(error.failed && { failed: error.failed }) };
}

type Failures = Pick<Sent, 'kind' | 'failed' | 'firstFailure'>;

/** How many requests failed, of all or of one kind. */
function countFailed({ kind, failed, firstFailure }: Failures, wanted?: number): Failed {
  const count = (kinds: number[]) =>
    wanted === undefined ? kinds.length : kinds.filter((each) => each === wanted).length;
  return { requests: count(failed), of: count(failed) + count(kind), why: firstFailure };
}

/** The same, if any failed. Throws if they were too many. */
export function failedOf(sent: Failures, wanted?: number): Failed | undefined {
  const failed = countFailed(sent, wanted);
  if (failed.requests > failed.of * HIGHEST_SHARE_OF_FAILED) {
    const message = `${failed.requests} of ${failed.of} requests failed: ${failed.why}`;
    throw new TooManyFailed(message, failed, sent);
  }
  return failed.requests > 0 ? failed : undefined;
}

class TooManyFailed extends ToolFailed {
  readonly sent: Failures;
  constructor(message: string, failed: Failed, sent: Failures) {
    super(message, failed);
    this.sent = sent;
  }
}

/** If too many requests of the whole traffic failed, a single one has no figures either, but its own count. */
export function missingForKind(error: unknown, kind: number): Missing {
  const missing = missingAfter(error);
  if (!(error instanceof TooManyFailed)) return missing;
  const failed = countFailed(error.sent, kind);
  const details = `In the whole traffic, ${missing.details}. Of this request, ${failed.requests} of ${failed.of} failed.`;
  return { ...missing, details, failed };
}

/** The size of the shop, and how many seconds the steps take. */
export interface Plan {
  readonly customers: number;
  readonly carts: number;
  readonly warmUp: number;
  readonly maximum: number;
  readonly traffic: number;
  readonly alone: number;
}

interface PlannedStep {
  readonly step: Step;
  readonly requests: readonly ShopRequest[];
  /** Or a share of the maximum that the server reached with the whole traffic before. */
  readonly load: Load | { readonly shareOfMaximum: number };
  readonly seconds: number;
  readonly roundTripMs: number;
}

/** The steps through which each server runs, in this order. */
export function stepsOf(plan: Plan): PlannedStep[] {
  const whole = { requests: REQUESTS, roundTripMs: 1 };
  const alone = () =>
    shuffled(REQUESTS).map((request) => ({ requests: [request], roundTripMs: 1 }));
  const maximum = { load: AS_MANY_AS_POSSIBLE, seconds: plan.maximum };
  return [
    { ...whole, step: 'warm-up', load: AS_MANY_AS_POSSIBLE, seconds: plan.warmUp },
    // Before the single requests, so that the highest memory is that of the whole traffic.
    { ...whole, step: 'whole traffic, maximum', ...maximum },
    { ...whole, step: 'whole traffic, maximum', ...maximum, roundTripMs: 5 },
    ...alone().map((one) => ({ ...one, step: 'alone, maximum' as const, ...maximum })),
    ...[100, 200, 400].map((perSecond) => ({
      ...{ ...whole, step: 'whole traffic' as const, load: { perSecond }, seconds: plan.traffic },
    })),
    {
      ...{ ...whole, step: 'whole traffic', seconds: plan.traffic },
      load: { shareOfMaximum: HIGHEST_SHARE_OF_MAXIMUM },
    },
    ...alone().map((one) => ({
      ...{ ...one, step: 'alone, little traffic' as const, load: { perSecond: 10 } },
      seconds: plan.alone,
    })),
  ];
}

type Description = Omit<Measurement, 'figures' | 'missing'>;

/** What each measurement of a step is about: a request alone, or the whole traffic and each request within it. */
function describe(
  { step, requests, seconds, roundTripMs }: PlannedStep,
  load: Measurement['load'],
  { tool, runtime }: Client,
  { customers }: Plan,
  database: string,
): [Description, ...Description[]] {
  const { name, version, build, commit, code } = tool;
  const rest = {
    way: { role: 'main', code } as const,
    tool: { name, version, ...(build && { build }), ...(commit && { commit }) },
    conditions: {
      ...{ runtime, database, customers, orders: customers * 10, roundTripMs },
      ...{ connections: CONNECTIONS, serverCores: 1, serverMemoryGb: SERVER_MEMORY_GB },
      requestLimitSeconds: REQUEST_LIMIT_SECONDS,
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

async function noteStatements(database: pg.Client, track: 'top' | 'none'): Promise<void> {
  await database.query(`alter system set pg_stat_statements.track = '${track}'`);
  await database.query('select pg_reload_conf()');
  // The other connections hear of it a moment later.
  await database.query('select pg_sleep(0.1)');
}

interface Setting {
  readonly client: Client;
  readonly shop: ShopServer;
  readonly fresh: FreshDatabase;
  readonly database: MeasuredDatabase;
  /** The path of the load generator, and the core on which it runs. */
  readonly generator: string;
  readonly loadCore: number;
  readonly plan: Plan;
  /** Of the run. */
  readonly id: string;
}

/** Runs one server through all steps. */
export async function measureSteps(setting: Setting): Promise<Measurement[]> {
  const { client, shop, fresh, database, generator, loadCore, plan, id } = setting;
  if (!isRunning(shop.pid)) throw new ToolFailed('The server ended before the first step.');
  await fresh.database.query('create extension pg_stat_statements');
  await noteStatements(fresh.database, 'none');
  await fresh.database.query('checkpoint');
  const about = await databaseOf(fresh.database);
  const readServer = cpuReaderOf(shop.pid);
  const readDatabase = cpuReaderOf(database.pid);
  let carts = 0;
  const stock = {
    customers: plan.customers,
    nextCart() {
      if (carts === plan.carts) throw new Error(`All ${plan.carts} carts have been checked out.`);
      return ++carts;
    },
  };

  /** Sends the traffic of a step, and returns the figures of its first measurement, and all answers. */
  async function measure(planned: PlannedStep, load: Load): Promise<[Figures, Sent]> {
    const { step, requests, seconds, roundTripMs } = planned;
    database.network.setRoundTrip(roundTripMs);
    const withStatements = step === 'alone, little traffic';
    if (withStatements) await noteStatements(fresh.database, 'top');
    const before = await measureRoundTrip(fresh.database);
    if (withStatements) await fresh.database.query('select pg_stat_statements_reset()');

    const read = () => ({
      ...{ at: Date.now(), server: readServer(), database: readDatabase() },
      ...{ own: process.cpuUsage(), stolen: stolenMs() },
    });
    const course = [read()];
    const timer = setInterval(() => {
      // The step fails by itself when the server has ended.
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
    if (!isRunning(shop.pid)) throw new ToolFailed(SERVER_ENDED);
    const failed = failedOf(sent);
    const connections = await states?.counts();
    const [first, last] = [course[0] ?? read(), read()];

    const databaseMs = withStatements ? await statementTime(fresh.database) : undefined;
    if (databaseMs === 0) throw new Error('PostgreSQL noted the time of no statement.');
    if (withStatements) await noteStatements(fresh.database, 'none');
    const after = await measureRoundTrip(fresh.database);
    const answers = sent.end.length;
    if (answers === 0) throw new Error('No request was sent.');

    // Not from reading to reading, because the load generator takes a moment to start.
    const passed = msUnderWay(sent);
    const own = process.cpuUsage(first.own);
    const figures: Figures = {
      perSecond: (answers * 1000) / passed,
      ...(failed && { failed }),
      cpuMs: (last.server - first.server) / answers,
      ...(databaseMs !== undefined && { databaseMs: databaseMs / answers }),
      ...lateOf(sent, load),
      machine: {
        serverCores: (last.server - first.server) / passed,
        databaseCores: (last.database - first.database) / passed,
        senderCores: (sent.cpuMs + (own.user + own.system) / 1000) / passed,
        stolenCores: (last.stolen - first.stolen) / passed,
        ...(connections && { connections }),
        roundTripMs: [before, after],
      },
    };
    if (step === 'warm-up') {
      return [{ ...figures, cpuCourse: courseOf(course, sent) }, sent];
    }
    return [
      {
        ...figures,
        responseTimes: responseTimesOf(sent),
        ...(!step.startsWith('alone') && {
          pauses: { delayedByMs: DELAYED_BY_MS, each: pausesOf(sent) },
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
    const [whole, ...within] = describe(planned, load, client, plan, about);
    const skip = (missing: Missing) =>
      measurements.push(...[whole, ...within].map((each) => ({ ...each, missing })));
    if (!isRunning(shop.pid)) {
      skip({ reason: 'not measured', details: 'The server had ended in an earlier step.' });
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
    try {
      const [figures, sent] = await measure(planned, load);
      if (planned.step === 'whole traffic, maximum' && planned.roundTripMs === 1) {
        maximum = figures.perSecond;
      }
      measurements.push({ ...whole, figures });
      for (const [kind, each] of within.entries()) {
        measurements.push({ ...each, ...figuresOfKind(sent, kind, load, figures.perSecond) });
      }
    } catch (error) {
      const missing = missingAfter(error);
      console.error(`  ${planned.step}: ${missing.details}`);
      measurements.push({ ...whole, missing });
      for (const [kind, each] of within.entries()) {
        measurements.push({ ...each, missing: missingForKind(error, kind) });
      }
    }
  }
  return measurements;
}

/** The requests of the shop decide whether a tool failed, and not our question about the connections. */
function unlessToolFailed(error: unknown): undefined {
  if (!(error instanceof ToolFailed)) throw error;
}

/** Asks the server again and again how many of its connections are in use, until it is stopped. */
function watchPool(shop: ShopServer) {
  const stopped = new AbortController();
  const counts = { asked: 0, allInUse: 0, waiting: 0 };
  let sum = 0;
  const watching = (async () => {
    while (!stopped.signal.aborted) {
      await setTimeout(POOL_EVERY_MS);
      const reply = await shop.ask('GET', '/pool').catch(unlessToolFailed);
      if (reply === undefined) continue;
      const { body } = reply;
      if (body === null) throw new Error('The server does not know the pool of its connections.');
      const { inUse, waiting } = body as { inUse: number; waiting: number };
      counts.asked++;
      sum += inUse;
      if (inUse >= CONNECTIONS) counts.allInUse++;
      if (waiting > 0) counts.waiting++;
    }
  })();
  // Noticed when it is stopped.
  watching.catch(() => {});
  return {
    stop: () => stopped.abort(),
    async counts() {
      await watching;
      return counts.asked > 0 ? { ...counts, inUse: sum / counts.asked } : undefined;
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

const databaseOf = async (database: pg.Client): Promise<string> =>
  `PostgreSQL ${(await database.query('show server_version')).rows[0].server_version.split(' ')[0]}`;

const responseTimesOf = ({ due, end }: Pick<Sent, 'due' | 'end'>) =>
  countsOf(end.map((at, i) => at - (due[i] ?? 0)));

/** How late the requests were sent, if they were due at a certain moment. */
const lateOf = ({ due, sent }: Pick<Sent, 'due' | 'sent'>, load: Load) =>
  'perSecond' in load && { sentLate: countsOf(sent.map((at, i) => at - (due[i] ?? 0))) };

/** From the first request until the last answer. */
function msUnderWay({ sent, end }: Pick<Sent, 'sent' | 'end'>): number {
  const from = sent.reduce((a, b) => Math.min(a, b), Number.POSITIVE_INFINITY);
  const to = end.reduce((a, b) => Math.max(a, b), 0);
  return (to - from) / 1000;
}

/** The figures of one request within the whole traffic. */
function figuresOfKind(
  sent: Sent,
  kind: number,
  load: Load,
  allPerSecond: number,
): Pick<Measurement, 'figures' | 'missing'> {
  try {
    const failed = failedOf(sent, kind);
    const some = onlyKind(sent, kind);
    const perSecond = (allPerSecond * some.end.length) / sent.end.length;
    return {
      figures: {
        ...{ perSecond, ...(failed && { failed }), ...lateOf(some, load) },
        responseTimes: responseTimesOf(some),
      },
    };
  } catch (error) {
    return { missing: missingAfter(error) };
  }
}

function onlyKind({ kind, due, sent, end }: Sent, wanted: number) {
  const isWanted = (_: number, i: number) => kind[i] === wanted;
  return { due: due.filter(isWanted), sent: sent.filter(isWanted), end: end.filter(isWanted) };
}

/** The CPU time for each request between two readings, up to the last full interval. */
export function courseOf(
  readings: readonly { readonly at: number; readonly server: number }[],
  { start, end }: Pick<Sent, 'start' | 'end'>,
): NonNullable<Figures['cpuCourse']> {
  return readings.slice(1).flatMap(({ at, server }, i) => {
    const previous = readings[i];
    if (previous === undefined) return [];
    const answers = end.filter((us) => {
      const moment = start + us / 1000;
      return moment >= previous.at && moment < at;
    }).length;
    const second = Math.round((at - start) / 1000);
    return answers > 0 ? [{ second, cpuMs: (server - previous.server) / answers }] : [];
  });
}

/** What a server that couldn't be measured at all leaves behind. */
export const measuredNothing = (client: Client, plan: Plan, missing: Missing): Measurement[] =>
  stepsOf(plan).flatMap((planned) =>
    describe(planned, loadOf(planned, undefined), client, plan, 'PostgreSQL').map((each) => ({
      ...each,
      missing,
    })),
  );

/** Takes the figures from every request that wasn't answered rightly, and from the whole traffic. */
export function withoutProblems(
  measurements: readonly Measurement[],
  problems: readonly Problem[],
): Measurement[] {
  const missing = new Map<string, Missing>();
  // An answer that didn't come also leaves wrong rows behind, so what failed says more than what is wrong.
  const failed = problems.filter(({ reason }) => reason === 'the tool failed');
  const wrong = problems.filter(({ reason }) => reason === 'wrong answers');
  for (const { question, reason, details } of [...failed, ...wrong]) {
    const found = REQUESTS.filter(({ answers }) => answers.test(question));
    // One that nobody can place may concern them all.
    for (const { name } of [WHOLE_TRAFFIC, ...(found.length > 0 ? found : REQUESTS)]) {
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
