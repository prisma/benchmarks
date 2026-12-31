import type pg from 'pg';
import { shuffled } from '../tools.ts';
import type { Client, ShopServer } from './clients.ts';
import { countsOf } from './counts.ts';
import type { FreshDatabase, MeasuredDatabase } from './database.ts';
import { type Sent, send } from './load.ts';
import { measureRoundTrip } from './network.ts';
import { DELAYED_BY_MS, pausesOf } from './pauses.ts';
import type { Figures, Measurement, Missing, Step } from './results.ts';
import { type Load, REQUESTS, randomOf, type ShopRequest, trafficOf } from './traffic.ts';
import { cpuReaderOf, highestMemoryOf } from './usage.ts';

export const SERVER_MEMORY_GB = 2;
/** The default of all three tools. */
const CONNECTIONS = 10;
/** Enough that the server always has a request waiting. */
const AS_MANY_AS_POSSIBLE = { atOnce: 32 };
const HIGHEST_SHARE_OF_MAXIMUM = 0.8;
const COURSE_EVERY_MS = 5000;

/** Changes when what the whole traffic means changes other than by its requests and shares, which are stored. */
const WHOLE_TRAFFIC = { name: 'whole traffic', version: 1 };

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
      own: process.cpuUsage(),
    });
    const course = [read()];
    const timer = setInterval(() => course.push(read()), COURSE_EVERY_MS);
    // Every client gets the same requests at the same moments.
    const random = randomOf(
      [id, step, JSON.stringify(load), roundTripMs, ...requests.map(({ name }) => name)].join(),
    );
    const traffic = trafficOf(requests, load, seconds, stock, random);
    const sent = await send(generator, [loadCore], shop.url, traffic, load, seconds).finally(() =>
      clearInterval(timer),
    );
    const [first, last] = [course[0] ?? read(), read()];

    const databaseMs = withStatements ? await statementTime(fresh.database) : undefined;
    if (databaseMs === 0) throw new Error('PostgreSQL noted the time of no statement.');
    if (withStatements) await noteStatements(fresh.database, 'none');
    const after = await measureRoundTrip(fresh.database);
    const answers = sent.end.length;
    if (sent.failed > 0) {
      throw new Error(
        `${sent.failed} of ${sent.failed + answers} requests failed. The first: ${sent.firstFailure}`,
      );
    }
    if (answers === 0) throw new Error('No request was sent.');

    const passed = last.at - first.at;
    const own = process.cpuUsage(first.own);
    const figures: Figures = {
      perSecond: perSecondOf(sent),
      cpuMs: (last.server - first.server) / answers,
      ...(databaseMs !== undefined && { databaseMs: databaseMs / answers }),
      ...('perSecond' in load && {
        sentLate: countsOf(sent.sent.map((at, i) => at - (sent.due[i] ?? 0))),
      }),
      machine: {
        serverCores: (last.server - first.server) / passed,
        databaseCores: (last.database - first.database) / passed,
        senderCores: (sent.cpuMs + (own.user + own.system) / 1000) / passed,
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
    if (maximum === undefined && planned.step === 'whole traffic') {
      skip({ reason: 'failed', details: 'The step that finds the maximum failed.' });
      continue;
    }
    if (isAboveLimit(load, maximum)) {
      const details = `The maximum was ${Math.round(maximum ?? 0)} requests per second.`;
      skip({ reason: 'above 80% of the maximum', details });
      continue;
    }
    try {
      const [figures, sent] = await measure(planned, load as Load);
      if (planned.step === 'whole traffic, maximum' && planned.roundTripMs === 1) {
        maximum = figures.perSecond;
      }
      measurements.push({ ...whole, figures });
      for (const [kind, each] of within.entries()) {
        const some = onlyKind(sent, kind);
        const perSecond = (figures.perSecond * some.end.length) / sent.end.length;
        measurements.push({
          ...each,
          figures: { perSecond, responseTimes: responseTimesOf(some) },
        });
      }
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      console.error(`  ${planned.step}: ${details}`);
      skip({ reason: 'failed', details });
    }
  }
  return measurements;
}

const isAboveLimit = (load: Measurement['load'], maximum = Number.POSITIVE_INFINITY) =>
  !('shareOfMaximum' in load) &&
  'perSecond' in load &&
  load.perSecond > maximum * HIGHEST_SHARE_OF_MAXIMUM;

const databaseOf = async (database: pg.Client): Promise<string> =>
  `PostgreSQL ${(await database.query('show server_version')).rows[0].server_version.split(' ')[0]}`;

const responseTimesOf = ({ due, end }: Pick<Sent, 'due' | 'end'>) =>
  countsOf(end.map((at, i) => at - (due[i] ?? 0)));

/** Answers per second, from the first request until the last answer. */
function perSecondOf({ sent, end }: Pick<Sent, 'sent' | 'end'>): number {
  const from = sent.reduce((a, b) => Math.min(a, b), Number.POSITIVE_INFINITY);
  const to = end.reduce((a, b) => Math.max(a, b), 0);
  return end.length / ((to - from) / 1e6);
}

function onlyKind({ kind, due, end }: Sent, wanted: number) {
  const isWanted = (_: number, i: number) => kind[i] === wanted;
  return { due: due.filter(isWanted), end: end.filter(isWanted) };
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
export const measuredNothing = (client: Client, plan: Plan, details: string): Measurement[] =>
  stepsOf(plan).flatMap((planned) =>
    describe(planned, loadOf(planned, undefined), client, plan, 'PostgreSQL').map((each) => ({
      ...each,
      missing: { reason: 'failed', details },
    })),
  );

/** Takes the figures from every request that was answered wrongly, and from the whole traffic. */
export function withoutWrongAnswers(
  measurements: readonly Measurement[],
  problems: readonly string[],
): Measurement[] {
  const wrong = new Map<string, string>();
  for (const problem of problems) {
    const [question = ''] = problem.split('\n');
    const found = REQUESTS.filter(({ answers }) => answers.test(question));
    // One that nobody can place may concern them all.
    const names = (found.length > 0 ? found : REQUESTS).map(({ name }) => name);
    for (const name of [WHOLE_TRAFFIC.name, ...names]) wrong.set(name, problem);
  }
  return measurements.map((each) => {
    const details = wrong.get(each.task.name);
    if (details === undefined) return each;
    const { figures: _figures, missing: _missing, ...about } = each;
    return { ...about, missing: { reason: 'wrong answers', details } };
  });
}
