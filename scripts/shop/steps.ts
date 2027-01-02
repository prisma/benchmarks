import { dirname } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import type pg from 'pg';
import type { KindName } from '../../shop/caller.ts';
import { shuffled } from '../tools.ts';
import type { Problem } from './answers.ts';
import { indexesOf, type SlowCase, slowCasesOf } from './cases.ts';
import {
  type Client,
  RanOutOfMemory,
  REQUEST_TIMEOUT_SECONDS,
  type ShopServer,
  ToolFailed,
  youngShopOf,
} from './clients.ts';
import { countsOf } from './counts.ts';
import type { FreshDatabase, MeasuredDatabase, Size, WithFreshDatabase } from './database.ts';
import { type LoadResult, send } from './load.ts';
import { measureRoundTrip } from './network.ts';
import { DELAY_THRESHOLD_MS, pausesOf } from './pauses.ts';
import { MIN_WAL_WRITE_MS } from './postgres-settings.ts';
import {
  type FailedRequests,
  type Figures,
  foreignText,
  isWayOfOneRequest,
  type Measurement,
  type Missing,
  type Observed,
  plainTextOf,
  SINGLE_CALLS,
  STOPPED_WHILE_BUSY,
  type Step,
  type Supplies,
  type SuppliesUsed,
  type Task,
  type Way,
  withoutFigures,
} from './results.ts';
import {
  type Load,
  pathInWay,
  REQUESTS,
  type RequestKind,
  randomOf,
  type Stock,
  trafficOf,
} from './traffic.ts';
import { coreBusyMs, cpuReaderOf, highestMemoryOf, isRunning, stolenMs } from './usage.ts';

export const SERVER_MEMORY_GB = 2;
/** The default of all three tools. */
export const CONNECTIONS = 10;
/** Enough that the server always has a request waiting. */
const AS_MANY_AS_POSSIBLE = { atOnce: 32 };
const HIGHEST_SHARE_OF_MAXIMUM = 0.8;
/** If more fail, the answers that did arrive would flatter the tool. */
const HIGHEST_SHARE_OF_FAILED = 0.01;
const COURSE_EVERY_MS = 5000;
const POOL_EVERY_MS = 100;

const PAYMENTS = 'payments beside product pages';
/**
 * Raise the version when the results before and after can't be compared, also when a request gets a new
 * version. Other requests or shares alone don't need it, because those are stored.
 */
const WHOLE_TRAFFIC = { name: 'whole traffic', version: 2 } as const;

export function missingAfter(error: unknown): Missing {
  const details = foreignText(error instanceof Error ? error.message : String(error));
  if (error instanceof StoppedWhileBusy) return { reason: 'not measured', details };
  if (!(error instanceof ToolFailed)) return { reason: 'the test failed', details };
  return {
    reason: error instanceof RanOutOfMemory ? 'ran out of memory' : 'the tool failed',
    details,
    ...(error.failedRequests && { failedRequests: error.failedRequests }),
    ...(error instanceof TooManyFailed && error.observed && { observed: error.observed.inAll }),
  };
}

type Failures = Pick<LoadResult, 'kind' | 'failedKinds' | 'firstFailure'>;

export function countFailed(
  { kind, failedKinds, firstFailure }: Failures,
  wanted?: number,
): FailedRequests {
  const count = (kinds: number[]) =>
    wanted === undefined ? kinds.length : kinds.filter((each) => each === wanted).length;
  const failed = count(failedKinds);
  return { failed, sent: failed + count(kind), firstFailure: foreignText(firstFailure) };
}

/**
 * How many requests failed, of all or of one kind, or nothing if none did. An error if more than 1% did, unless the
 * failures are what the step shows.
 */
export function failuresIn(
  result: Failures,
  wanted?: number,
  { showsFailures = false } = {},
): FailedRequests | TooManyFailed | undefined {
  const requests = countFailed(result, wanted);
  const { failed, sent, firstFailure } = requests;
  if (failed > sent * HIGHEST_SHARE_OF_FAILED && !showsFailures) {
    const message = `${failed} of ${sent} requests failed. The first: ${plainTextOf(firstFailure)}`;
    return new TooManyFailed(message, requests, result);
  }
  return failed > 0 ? requests : undefined;
}

export class TooManyFailed extends ToolFailed {
  readonly result: Failures;
  /** What was seen in the step all the same. */
  observed?: { readonly inAll: Observed; readonly inKind: (kind: number) => Observed };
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
  const { observed: _, ...missing } = missingAfter(error);
  if (!(error instanceof TooManyFailed)) return missing;
  const failedRequests = countFailed(error.result, kind);
  const { failed, sent } = failedRequests;
  const details = `Too many requests of the whole traffic failed, but only ${failed} of ${sent} of this kind. ${plainTextOf(missing.details)}`;
  return {
    ...missing,
    details: failed > sent * HIGHEST_SHARE_OF_FAILED ? missing.details : foreignText(details),
    failedRequests,
    ...(error.observed && { observed: error.observed.inKind(kind) }),
  };
}

type ShopName = Size['name'];

export interface Plan {
  readonly sizes: Record<ShopName, Size>;
  readonly warmUpSeconds: number;
  /** For the young shop, whose tables the server's connections haven't met before. */
  readonly youngWarmUpSeconds: number;
  /** For each request that is measured alone and that the whole traffic doesn't send in this way, in each shop. */
  readonly aloneWarmUpSeconds: number;
  readonly maximumSeconds: number;
  readonly trafficSeconds: number;
  readonly aloneSeconds: number;
  /** For each case of a slow query: its warm-up, and how many answers it gets after that. */
  readonly caseWarmUpSeconds: number;
  /** Of the requests that warm up a case that writes. */
  readonly shareOfWarmUpRequests: number;
  readonly caseAnswers: number;
  /** The same for the cases that get enough answers for a p95. */
  readonly manyCaseAnswers: number;
  /** For the payments beside product pages. */
  readonly paymentSeconds: number;
  /** For the calls without a web server: all kinds together, and then each by itself, in each of its two ways. */
  readonly singleWarmUpSeconds: number;
  readonly singleSeconds: number;
  /** For the memory of all servers at the same time: with little traffic, and then with steady traffic. */
  readonly memoryLittleSeconds: number;
  readonly memorySteadySeconds: number;
  readonly memoryEverySeconds: number;
  readonly coldStarts: number;
}

export interface PlannedStep {
  readonly step: Step;
  readonly shopName: ShopName;
  /** This step has no record. If the benchmark itself fails in one that prepares only the next step, that one has no figures. */
  readonly onlyPrepares?: 'the next step' | 'several steps';
  /** Why no run does this step. It has a record that says so. */
  readonly leftOut?: string;
  readonly requests: readonly RequestKind[];
  /** If not that of the server. */
  readonly way?: Way;
  /** A fixed load, or a share of the maximum that this server reached earlier with the whole traffic. */
  readonly load: Load | { readonly shareOfMaximum: number };
  readonly seconds: number;
  readonly roundTripMs: number;
  /** If exactly so many requests are sent in these seconds, and not as many as chance gives. */
  readonly answers?: number;
  readonly taskSize?: SlowCase['taskSize'];
  /** If not those of the shop. */
  readonly indexes?: SlowCase['indexes'];
}

/** So few at once in the warm-up of a case that takes long that none waits 10 seconds for its turn, and has then failed. */
const FEW_AT_ONCE = { atOnce: 4 };
const RATE_OF_SHORT_CASES = 5;
const LONGEST_WARM_UP_SECONDS = 60;

/**
 * The cases of the slow queries, each directly after its own warm-up: in a random order those that only read, then those
 * that write, and then the payments, which may leave much work behind.
 */
export const slowStepsOf = (plan: Plan, client: Client): PlannedStep[] => {
  const all = slowCasesOf(client);
  const inOrder = [
    all.filter(({ writes }) => !writes),
    all.filter(({ writes, beside }) => writes && !beside),
    all.filter(({ beside }) => beside),
  ].flatMap(shuffled);
  return inOrder.flatMap(
    ({ request, perSecond, beside, hasManyAnswers, sameAs: _, writes, ...one }): PlannedStep[] => {
      const planned = { ...one, requests: [request] };
      const answers = hasManyAnswers ? plan.manyCaseAnswers : plan.caseAnswers;
      return [
        {
          ...{ ...planned, step: 'warm-up', seconds: plan.caseWarmUpSeconds },
          onlyPrepares: 'the next step',
          load: perSecond < RATE_OF_SHORT_CASES ? FEW_AT_ONCE : AS_MANY_AS_POSSIBLE,
          ...(writes && {
            answers: Math.ceil(writes.warmUpRequests * plan.shareOfWarmUpRequests),
          }),
        },
        beside
          ? {
              ...{ ...planned, step: PAYMENTS },
              requests: [
                { ...beside.request, share: beside.perSecond },
                { ...request, share: perSecond },
              ],
              ...{
                load: { perSecond: beside.perSecond + perSecond },
                seconds: plan.paymentSeconds,
              },
            }
          : {
              ...{ ...planned, step: 'slow queries', load: { perSecond } },
              ...{ answers, seconds: answers / perSecond },
            },
      ];
    },
  );
};

/** Where each tool has the call. Those that the shop makes, too, are in its own files. */
export const FILES_OF_SINGLE_CALLS: Record<KindName, string> = {
  'read 1 customer': 'single-calls.ts',
  'read 50 customers': 'single-calls.ts',
  'read 5,000 customers': 'single-calls.ts',
  'read 50 customers with their latest 3 orders': 'calls.ts',
  'create 1 product': 'single-calls.ts',
  'update 1 product': 'single-calls.ts',
  'upsert 1 product': 'single-calls.ts',
  'delete 1 product': 'single-calls.ts',
  'create 100 products': 'more-calls.ts',
  'add up the orders of 50 customers': 'calls.ts',
  'read the latest order of each of 50 customers': 'single-calls.ts',
  'take the next open order': 'calls.ts',
};

/** One at a time tells what a call costs, and as many as there are connections, what changes on a busy server. */
const CALLS_AT_ONCE = [1, CONNECTIONS];

/** Each kind of call by itself, in a random order. They have a process of their own (see single-calls.ts). */
export const singleStepsOf = (
  plan: Plan,
  { way, singleCalls }: Client,
  callsAtOnce: readonly number[] = CALLS_AT_ONCE,
): (PlannedStep & { readonly load: { readonly atOnce: number } })[] =>
  singleCalls === undefined
    ? []
    : shuffled(SINGLE_CALLS.flatMap((name) => callsAtOnce.map((atOnce) => ({ name, atOnce })))).map(
        ({ name, atOnce }) => ({
          ...{ step: 'single calls', shopName: 'grown', load: { atOnce } },
          ...{ seconds: plan.singleSeconds, roundTripMs: 0 },
          requests: [
            {
              ...{ name, version: 1, share: 0, answerNames: /^$/ },
              next() {
                throw new Error(`"${name}" is no request to a server.`);
              },
            },
          ],
          way: {
            role: 'main',
            code: `${dirname(way.code)}/${FILES_OF_SINGLE_CALLS[name]}`,
          },
        }),
      );

export function stepsOf(plan: Plan, client: Client): PlannedStep[] {
  const { way, requestsAlone, requestsWithOptionOnlyAlone = [], otherWays = {} } = client;
  const whole = {
    requests: REQUESTS.filter(({ share }) => share > 0),
    ...{ shopName: 'grown' as const, roundTripMs: 1 },
  };
  const withOption = (request: RequestKind, other: Way): RequestKind => ({
    ...request,
    next(...given) {
      const planned = request.next(...given);
      return { ...planned, path: pathInWay(planned.path, other) };
    },
  });
  const alone = REQUESTS.flatMap((request) => {
    const other = otherWays[request.name];
    const hasOptionOnlyAlone = requestsWithOptionOnlyAlone.includes(request.name);
    const isLeftOut = requestsAlone?.includes(request.name) === false;
    return [
      {
        requests: [hasOptionOnlyAlone ? withOption(request, way) : request],
        needsWarmUp: !isLeftOut && (hasOptionOnlyAlone || request.share === 0),
        ...(isLeftOut && {
          leftOut: `With ${way.option}, this request is done as without it.`,
        }),
      },
      ...(other ? [{ requests: [withOption(request, other)], needsWarmUp: true, way: other }] : []),
    ].map((each) => ({ ...each, roundTripMs: 1 }));
  });
  const maximum = { load: AS_MANY_AS_POSSIBLE, seconds: plan.maximumSeconds };
  const wholeMaximum = { ...whole, ...maximum, step: 'whole traffic, maximum' as const };
  const wholeTraffic = {
    ...{ ...whole, step: 'whole traffic' as const, seconds: plan.trafficSeconds },
    ...(way.role === 'faster option' && {
      leftOut: 'The faster options are measured only at the maximum and at 10 requests per second.',
    }),
  };
  const warmUp = { ...whole, step: 'warm-up' as const, load: AS_MANY_AS_POSSIBLE };
  // The warm-up with the whole traffic doesn't run the code of the other ways, nor that of the requests without a
  // share of it. Without a warm-up of their own, they would be slower in their first seconds than the others.
  const aloneWarmUp = {
    step: 'warm-up' as const,
    onlyPrepares: 'the next step' as const,
    seconds: plan.aloneWarmUpSeconds,
  };
  return [
    { ...warmUp, seconds: plan.warmUpSeconds },
    // Before the single requests, so that the highest memory is that of the whole traffic.
    wholeMaximum,
    { ...wholeMaximum, roundTripMs: 5 },
    ...shuffled(alone).flatMap(({ needsWarmUp, ...one }) => {
      const inGrown = { ...one, ...maximum, shopName: 'grown' as const };
      const measured = { ...inGrown, step: 'alone, maximum' as const };
      // Directly before its own step, so that it changes as little as possible for the others.
      return needsWarmUp ? [{ ...inGrown, ...aloneWarmUp }, measured] : [measured];
    }),
    ...[100, 200, 400].map((perSecond) => ({ ...wholeTraffic, load: { perSecond } })),
    { ...wholeTraffic, load: { shareOfMaximum: HIGHEST_SHARE_OF_MAXIMUM } },
    // Only here does the server open the young shop, so that this adds nothing to the highest memory.
    {
      ...warmUp,
      shopName: 'young',
      seconds: plan.youngWarmUpSeconds,
      onlyPrepares: 'several steps',
    },
    // The code is warm by now, but the connections to the young shop haven't met these queries yet.
    ...alone
      .filter(({ needsWarmUp }) => needsWarmUp)
      .map(({ needsWarmUp: _, ...one }) => ({
        ...{ ...one, ...aloneWarmUp, shopName: 'young' as const, load: { perSecond: 100 } },
        onlyPrepares: 'several steps' as const,
      })),
    // The steps of both shops are shuffled together: with little traffic, Node throws away optimised code after a
    // while, and if one shop always came last, that would look like an effect of its data.
    ...shuffled(
      (['grown', 'young'] as const).flatMap((shopName) =>
        alone.map(({ needsWarmUp: _, ...one }) => ({ ...one, shopName })),
      ),
    ).map((one) => ({
      ...{ ...one, step: 'alone, little traffic' as const, load: { perSecond: 10 } },
      seconds: plan.aloneSeconds,
    })),
  ];
}

const leftOutBecause = (why: string): Missing => ({
  reason: 'left out on purpose',
  details: foreignText(why),
});

const measuresOneRequest = (step: Step) =>
  step.startsWith('alone') ||
  ['slow queries', 'single calls', 'counting queries', 'cold start'].some((one) => one === step);

type Description = Omit<Measurement, 'start' | 'figures' | 'missing'>;

/** What each measurement of a step is about: a request alone, or the whole traffic and each request within it. */
export function describe(
  { step, shopName, requests, seconds, roundTripMs, way, taskSize, indexes }: PlannedStep,
  load: Measurement['load'],
  client: Client,
  { sizes }: Plan,
  database: string,
): [Description, ...Description[]] {
  const { runtime, requestsWithOptionOnlyAlone } = client;
  const { name, version, build, commit } = client.tool;
  const { customers, ordersPerCustomer, products, reviewsPerProduct } = sizes[shopName];
  const isAlone = measuresOneRequest(step) || (step === 'memory' && requests.length === 1);
  const rest = {
    way: way ?? {
      ...client.way,
      ...(requestsWithOptionOnlyAlone && !isAlone && { mainWayFor: requestsWithOptionOnlyAlone }),
    },
    tool: { name, version, ...(build && { build }), ...(commit && { commit }) },
    conditions: {
      ...{ runtime, database, roundTripMs, indexes: indexes ?? 'those of the shop' },
      ...(taskSize && { taskSize }),
      shop: {
        ...{ name: shopName, customers, ordersPerCustomer, products, reviewsPerProduct },
        customersWithLongHistory: sizes[shopName].longHistories,
        productsInLargeCategory: sizes[shopName].largeCategory,
        openOrders: sizes[shopName].openOrders,
      },
      ...{ connections: CONNECTIONS, serverCores: 1, serverMemoryGb: SERVER_MEMORY_GB },
      minWalWriteMs: MIN_WAL_WRITE_MS,
      requestTimeoutSeconds: REQUEST_TIMEOUT_SECONDS,
    },
    ...{ step, load, seconds },
  };
  const single = requests.map((each) => ({
    task: { name: each.name, version: each.version },
    ...rest,
    // Only the payments are done in this way, and the product pages beside them as always.
    ...(step === PAYMENTS &&
      REQUESTS.some(({ name }) => name === each.name) && {
        way: { ...rest.way, code: client.way.code },
      }),
  }));
  const [only] = single;
  if (only !== undefined && isAlone) return [only];
  const shares = Object.fromEntries(requests.map((each) => [each.name, each.share]));
  const whole = { task: { ...WHOLE_TRAFFIC, shares }, ...rest };
  return step === 'warm-up' || step === 'memory' ? [whole] : [whole, ...single];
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

export async function trackStatements(database: pg.Client, track: 'top' | 'none'): Promise<void> {
  await database.query(`alter system set pg_stat_statements.track = '${track}'`);
  await database.query('select pg_reload_conf()');
  // The other connections hear of it a moment later.
  await database.query('select pg_sleep(0.1)');
}

const usedUpError = (what: string, all: number) =>
  new Error(
    `The benchmark ran out of ${what}: all ${all} have been used. Raise their number in scripts/shop/plans.ts.`,
  );

/** Hands out each cart and each open order once. */
export function stockOf(size: Size): Stock & { used(): Supplies } {
  let carts = 0;
  let packed = 0;
  let batches = 0;
  return {
    size,
    nextCart() {
      if (carts === size.cartsToCheckOut) throw usedUpError('carts', size.cartsToCheckOut);
      return ++carts;
    },
    useOpenOrder() {
      if (packed === size.openOrders) throw usedUpError('open orders', size.openOrders);
      packed++;
    },
    nextBatch: () => ++batches,
    used: () => ({
      carts: { used: carts, of: size.cartsToCheckOut },
      openOrders: { used: packed, of: size.openOrders },
    }),
  };
}

interface MeasuringOptions {
  readonly client: Client;
  readonly shop: ShopServer;
  readonly database: MeasuredDatabase;
  /** The path of the load generator, and the core on which it runs. */
  readonly generator: string;
  readonly loadCore: number;
  readonly plan: Plan;
  /** The id of the run, from which the random traffic follows. */
  readonly id: string;
}

interface MeasureStepsOptions extends MeasuringOptions {
  readonly grown: FreshDatabase;
  readonly withYoung: WithFreshDatabase;
  /** Also called if the steps fail, for example because the carts ran out. */
  noteSupplies(used: SuppliesUsed[string]): void;
}

/** From which the random traffic of a step follows. It doesn't have the way, so that all ways get the same requests. */
export const seedOf = (
  id: string,
  { shopName, step, roundTripMs, requests, taskSize }: PlannedStep,
  load: Load,
): string =>
  [
    ...[id, shopName, step, JSON.stringify(load), roundTripMs],
    ...requests.map(({ name }) => name),
    ...(taskSize ? [taskSize.name] : []),
  ].join();

type TimedFigures = Figures & { readonly perSecond: number };

/** What measures the steps of one server, in the copies of the shops that were opened with `open`. */
async function measuringOf(setting: MeasuringOptions) {
  const { client, shop, database, generator, loadCore, plan, id } = setting;
  if (serversStoppedWhileBusy.has(shop)) throw new StoppedWhileBusy();
  if (!isRunning(shop.pid)) throw await shop.howItEnded();
  const readServer = cpuReaderOf(shop.pid);
  const readDatabase = cpuReaderOf(database.pid);
  const opened = async ({ database }: FreshDatabase, name: ShopName) => {
    await database.query('create extension pg_stat_statements');
    await trackStatements(database, 'none');
    await database.query('checkpoint');
    const server = name === 'young' ? youngShopOf(shop) : shop;
    return {
      ...{ rows: database, server, stock: stockOf(plan.sizes[name]) },
      setIndexes: indexesOf(database),
    };
  };
  const shops: Partial<Record<ShopName, Awaited<ReturnType<typeof opened>>>> = {};
  const open = async (fresh: FreshDatabase, name: ShopName) => {
    shops[name] = await opened(fresh, name);
  };

  /** Sends the traffic of a step, and returns the figures of its first measurement, and all answers. */
  async function measure(planned: PlannedStep, load: Load): Promise<[TimedFigures, LoadResult]> {
    const { step, requests, seconds, roundTripMs } = planned;
    const opened = shops[planned.shopName];
    if (!opened) throw new Error(`The ${planned.shopName} shop is not open yet.`);
    const { server, stock, rows, setIndexes } = opened;
    await setIndexes(planned.indexes ?? 'those of the shop');
    // Cleans up what earlier steps left behind of the orders and products that they changed. Else a faster tool,
    // which changes more of them, would slow down its own next steps. Without `index_cleanup on`, a vacuum
    // leaves the indexes as they are when few pages have changed.
    await rows.query('vacuum (index_cleanup on)');
    database.network.setRoundTrip(roundTripMs);
    const showsFailures = step === PAYMENTS;
    const withStatements =
      step === 'alone, little traffic' || step === 'slow queries' || showsFailures;
    if (withStatements) await trackStatements(rows, 'top');
    const before = await measureRoundTrip(rows);
    if (withStatements) await rows.query('select pg_stat_statements_reset()');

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
    const random = randomOf(seedOf(id, planned, load));
    const traffic = trafficOf(requests, load, seconds, stock, random, planned.answers);
    const states = step.endsWith('maximum') ? watchPool(server) : undefined;
    const stopWatching = () => {
      clearInterval(timer);
      states?.stop();
    };
    // A warm-up with a number of requests takes as long as the tool needs for them.
    const longest = 'atOnce' in load && planned.answers ? LONGEST_WARM_UP_SECONDS : seconds;
    const sent = await send(generator, [loadCore], server.url, traffic, load, longest).finally(() =>
      stopWatching(),
    );
    if (!isRunning(shop.pid)) throw await shop.howItEnded();
    const failed = failuresIn(sent, undefined, { showsFailures });
    const tooMany = failed instanceof TooManyFailed;
    const answers = sent.end.length;
    /** The state of the machine, and the figures that follow from the same readings. */
    const readState = async () => {
      const connections = await states?.counts();
      const [first, last] = [course[0] ?? read(), read()];
      const databaseMs = withStatements ? await statementTime(rows) : undefined;
      if (databaseMs === 0 && !tooMany)
        throw new Error('PostgreSQL recorded no statement in this step, so its time is not known.');
      if (withStatements) await trackStatements(rows, 'none');
      const after = await measureRoundTrip(rows);
      if (answers === 0 && !tooMany) throw new Error('No request was sent.');

      // The time between the readings would include the start of the load generator. But after the last answer that
      // came, the server may have been busy for long with requests that failed.
      const passed = tooMany ? last.at - sent.start : msUnderWay(sent);
      const own = process.cpuUsage(first.own);
      const machine: NonNullable<Figures['machine']> = {
        busyCores: {
          server: (last.server - first.server) / passed,
          database: (last.database - first.database) / passed,
          loadGenerator: (sent.generatorCpuMs + (own.user + own.system) / 1000) / passed,
          onLoadCore: (last.onLoadCore - first.onLoadCore) / passed,
        },
        stolenCores: (last.stolen - first.stolen) / passed,
        ...(connections && { connections }),
        measuredRoundTripMs: [before, after],
      };
      return { machine, databaseMs, passed, serverMs: last.server - first.server };
    };
    // Called only after the last reading, because it takes CPU time of its own.
    const pauses = () => ({ delayThresholdMs: DELAY_THRESHOLD_MS, each: pausesOf(sent) });
    if (tooMany) {
      // That the tool failed is known already, and must not be taken for a failure of the test.
      const state = await readState().catch((error: unknown) => {
        const reason = String(error).replace(/\s+/g, ' ');
        console.error(`  The state of the machine in a step that failed is not known: ${reason}`);
        return undefined;
      });
      failed.observed = {
        inAll: {
          ...timesOf(sent, load),
          ...(!measuresOneRequest(step) && { pauses: pauses() }),
          ...(state && { machine: state.machine }),
        },
        inKind: (kind) => timesOf(onlyKind(sent, kind), load),
      };
      throw failed;
    }
    const { machine, databaseMs, passed, serverMs } = await readState();
    const figures: TimedFigures = {
      perSecond: (answers * 1000) / passed,
      ...(failed && { failedRequests: failed }),
      cpuMsPerRequest: serverMs / answers,
      ...(databaseMs !== undefined && { databaseMsPerRequest: databaseMs / answers }),
      ...lateOf(sent, load),
      machine,
    };
    if (step === 'warm-up') {
      return [{ ...figures, cpuOverTime: cpuOverTimeOf(course, sent) }, sent];
    }
    return [
      {
        ...figures,
        responseTimes: responseTimesOf(sent),
        ...(!measuresOneRequest(step) && { pauses: pauses() }),
        ...(step === 'whole traffic, maximum' && { highestMemoryMb: highestMemoryOf(shop.pid) }),
      },
      sent,
    ];
  }

  const measurements: Measurement[] = [];
  let maximum: number | undefined;
  const measureAll = async (steps: readonly PlannedStep[]) => {
    let failedPreparation: Missing | undefined;
    for (const planned of steps) {
      const load = loadOf(planned, maximum);
      const [whole, ...within] = describe(planned, load, client, plan, database.version);
      const skip = (missing: Missing) =>
        measurements.push(...[whole, ...within].map((each) => ({ ...each, missing })));
      if (planned.leftOut !== undefined) {
        skip(leftOutBecause(planned.leftOut));
        continue;
      }
      const isIdle = await waitUntilFinished(
        shop,
        Object.values(shops).map(({ server }) => server),
      );
      if (planned.onlyPrepares) {
        // If the tool fails here, it fails in the next steps, too, and they say so.
        if (isKnown(load) && isRunning(shop.pid)) {
          await measure(planned, load)
            .catch(ignoreToolFailed)
            .catch((error: unknown) => {
              if (planned.onlyPrepares !== 'the next step') throw error;
              failedPreparation = missingAfter(error);
            });
        }
        continue;
      }
      const unprepared = failedPreparation;
      failedPreparation = undefined;
      if (!isRunning(shop.pid)) {
        skip({
          reason: 'not measured',
          details: foreignText(
            serversStoppedWhileBusy.has(shop)
              ? STOPPED_WHILE_BUSY
              : 'The server had ended in an earlier step.',
          ),
        });
        continue;
      }
      if (!isIdle) {
        skip({
          reason: 'not measured',
          details: foreignText('The server was still busy with the requests of an earlier step.'),
        });
        continue;
      }
      if (unprepared) {
        console.error(
          `  The warm-up for ${whole.task.name}, ${planned.step}: ${plainTextOf(unprepared.details)}`,
        );
        skip(unprepared);
        continue;
      }
      if (!isKnown(load)) {
        skip({
          reason: 'not measured',
          details: foreignText('The maximum is not known, so neither is 80% of it.'),
        });
        continue;
      }
      if (isAboveLimit(load, maximum)) {
        const details = `The maximum was ${Math.round(maximum ?? 0)} requests per second.`;
        skip({ reason: 'above 80% of the maximum', details: foreignText(details) });
        continue;
      }
      const start = new Date().toISOString();
      try {
        const [figures, sent] = await measure(planned, load);
        if (planned.step === 'whole traffic, maximum' && planned.roundTripMs === 1) {
          maximum = figures.perSecond;
        }
        measurements.push({ ...whole, start, figures });
        const showsFailures = planned.step === PAYMENTS;
        for (const [kind, each] of within.entries()) {
          measurements.push({
            ...each,
            start,
            ...figuresOfKind(sent, kind, load, figures.perSecond, showsFailures),
          });
        }
      } catch (error) {
        const missing = missingAfter(error);
        console.error(
          `  ${whole.task.name}, ${planned.step}, ${JSON.stringify(load)}: ${plainTextOf(missing.details)}`,
        );
        measurements.push({ ...whole, start, missing });
        for (const [kind, each] of within.entries()) {
          measurements.push({ ...each, start, missing: missingForKind(error, kind) });
        }
      }
    }
  };
  const suppliesUsed = () =>
    Object.fromEntries(Object.entries(shops).map(([name, { stock }]) => [name, stock.used()]));
  return { open, measureAll, measurements, suppliesUsed };
}

export async function measureSteps({
  grown,
  withYoung,
  noteSupplies,
  ...setting
}: MeasureStepsOptions): Promise<Measurement[]> {
  const { open, measureAll, measurements, suppliesUsed } = await measuringOf(setting);
  await open(grown, 'grown');
  const steps = stepsOf(setting.plan, setting.client);
  const firstInYoung = steps.findIndex(({ shopName }) => shopName === 'young');
  try {
    await measureAll(steps.slice(0, firstInYoung));
    // `withYoung` asks the server questions first, and it could answer them too late while it is busy.
    await finishOrStop(setting.shop, setting.shop);
    await withYoung(async (young) => {
      await open(young, 'young');
      await measureAll(steps.slice(firstInYoung));
    });
  } finally {
    noteSupplies(suppliesUsed());
  }
  return measurements;
}

/**
 * The cases of the slow queries, in copies of the shops that nobody has changed. In those of the other steps, a tool
 * would meet as many more orders as it has placed before. What a case does to the indexes goes away with the copy.
 */
export async function measureSlowQueries({
  grown,
  young,
  ...setting
}: MeasuringOptions & Readonly<Record<ShopName, FreshDatabase>>): Promise<Measurement[]> {
  const { open, measureAll, measurements } = await measuringOf(setting);
  await open(grown, 'grown');
  await open(young, 'young');
  await measureAll(slowStepsOf(setting.plan, setting.client));
  return measurements;
}

/** For our own question about the connections: only the requests of the shop decide whether a tool failed. */
function ignoreToolFailed(error: unknown): undefined {
  if (!(error instanceof ToolFailed)) throw error;
}

/**
 * Waits until the server has no more work with the database, and returns whether that came. After a step with
 * more requests than it could answer, it goes on with those that nobody waits for any more, and the next step
 * would be measured beside them. Each shop has connections of its own, so all that are open are asked.
 */
export async function waitUntilIdle(
  shops: readonly Pick<ShopServer, 'ask'>[],
  { seconds = 60, everyMs = 50 } = {},
): Promise<boolean> {
  const end = Date.now() + seconds * 1000;
  let timesIdle = 0;
  while (Date.now() < end) {
    const replies = await Promise.all(
      shops.map((shop) => shop.ask('GET', '/pool').catch(ignoreToolFailed)),
    );
    const isBusy = replies.some((reply) => {
      const state = reply?.body as { inUse: number; waiting: number } | null | undefined;
      return reply === undefined || (state && state.inUse + state.waiting > 0);
    });
    timesIdle = isBusy ? 0 : timesIdle + 1;
    // One request may be between two queries.
    if (timesIdle === 5) return true;
    await setTimeout(everyMs);
  }
  return false;
}

class StoppedWhileBusy extends Error {
  constructor() {
    super(STOPPED_WHILE_BUSY);
  }
}
const serversStoppedWhileBusy = new WeakSet<ShopServer>();
/** Servers that didn't finish in time. Until one has, each wait before a step is short, or it could hold up a run for hours. */
const slowToFinish = new WeakSet<ShopServer>();

interface Patience {
  readonly seconds?: number;
  readonly secondsAfterTimeout?: number;
}

/** Waits until a server has worked off all requests to some of its shops, and returns whether it did so in time. False if its process has ended. */
export async function waitUntilFinished(
  server: ShopServer,
  shops: readonly Pick<ShopServer, 'ask'>[],
  { seconds = 60, secondsAfterTimeout = 5 }: Patience = {},
): Promise<boolean> {
  if (!isRunning(server.pid)) return false;
  const isIdle = await waitUntilIdle(shops, {
    seconds: slowToFinish.has(server) ? secondsAfterTimeout : seconds,
  });
  if (isIdle) slowToFinish.delete(server);
  else slowToFinish.add(server);
  return isIdle;
}

/**
 * Waits until a server has finished its work, and stops it if that takes too long. Its figures so far stay, and its
 * remaining steps are not measured. That costs so much that a server always gets the whole time here.
 */
async function finishOrStop(server: ShopServer, shop: Pick<ShopServer, 'ask'>, seconds = 60) {
  const patience = { seconds, secondsAfterTimeout: seconds };
  if ((await waitUntilFinished(server, [shop], patience)) || !isRunning(server.pid)) return;
  console.error(
    `  ${server.client.name}: ${STOPPED_WHILE_BUSY} Its remaining steps are not measured.`,
  );
  serversStoppedWhileBusy.add(server);
  server.stop();
  await server.howItEnded();
}

/**
 * Copies of the shops for one server. The next copy of a shop takes the place of the one before, and dropping a database
 * ends a server on `pg` that still works with it. Right figures would then become a failure of the tool. So after each use,
 * this waits until the server has finished its work there, and stops it if it doesn't.
 */
export function shopsThatWaitFor(
  server: ShopServer,
  shops: Readonly<Record<ShopName, WithFreshDatabase>>,
  seconds?: number,
): Record<ShopName, WithFreshDatabase> {
  const copiesOf =
    (withCopy: WithFreshDatabase, shop: ShopServer): WithFreshDatabase =>
    (use) =>
      withCopy((fresh) => use(fresh).finally(() => finishOrStop(server, shop, seconds)));
  return {
    grown: copiesOf(shops.grown, server),
    young: copiesOf(shops.young, youngShopOf(server)),
  };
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
          'The number of connections in use is not known, because for each shop, the app must open exactly one pool of `pg`, with the address that it was given as `connectionString`. For this shop, it has opened none or several.',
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

/** What is known of the answers in a step in which too many requests failed. There may be none. */
const timesOf = (some: Pick<LoadResult, 'due' | 'sent' | 'end'>, load: Load): Observed =>
  some.end.length > 0 ? { responseTimes: responseTimesOf(some), ...lateOf(some, load) } : {};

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
  showsFailures: boolean,
): Pick<Measurement, 'figures' | 'missing'> {
  const failed = failuresIn(sent, kind, { showsFailures });
  const some = onlyKind(sent, kind);
  if (failed instanceof TooManyFailed) {
    return { missing: { ...missingAfter(failed), observed: timesOf(some, load) } };
  }
  return {
    figures: {
      perSecond: (allPerSecond * some.end.length) / sent.end.length,
      ...(failed && { failedRequests: failed }),
      ...lateOf(some, load),
      responseTimes: responseTimesOf(some),
    },
  };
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

/** What a server leaves behind that couldn't be measured at all, in all steps or in these. */
export const measurementsWithoutFigures = (
  client: Client,
  plan: Plan,
  database: string,
  missing: Missing,
  steps: readonly PlannedStep[] = [
    ...stepsOf(plan, client),
    ...slowStepsOf(plan, client),
    ...singleStepsOf(plan, client),
  ],
): Measurement[] =>
  steps
    .filter(({ onlyPrepares }) => !onlyPrepares)
    .flatMap((planned) =>
      describe(planned, loadOf(planned, undefined), client, plan, database).map((each) => ({
        ...each,
        missing: planned.leftOut === undefined ? missing : leftOutBecause(planned.leftOut),
      })),
    );

/**
 * Removes the figures of every request that a shop didn't answer rightly, and those of its whole traffic.
 * `askedInOtherWays` says how the shop was asked: each request that has another way in that one, and all others in the
 * usual way. A mistake in another way says nothing about the usual way of the same request.
 */
export function withoutWrongFigures(
  client: Client,
  measurements: readonly Measurement[],
  {
    shopName,
    askedInOtherWays,
  }: { readonly shopName: ShopName; readonly askedInOtherWays: boolean },
  problems: readonly Problem[],
): Measurement[] {
  const isInOtherWay = ({ way, step, task }: Measurement) =>
    (way.option !== undefined && way.option === client.otherWays?.[task.name]?.option) ||
    (measuresOneRequest(step) && client.requestsWithOptionOnlyAlone?.includes(task.name) === true);
  const hasOtherWay = (name: Task) =>
    client.otherWays?.[name] !== undefined ||
    client.requestsWithOptionOnlyAlone?.includes(name) === true;
  const missing = { usualWay: new Map<string, Missing>(), otherWay: new Map<string, Missing>() };
  // An answer that didn't come also leaves wrong rows behind, so what failed says more than what is wrong.
  const failed = problems.filter(({ reason }) => reason === 'the tool failed');
  const wrong = problems.filter(({ reason }) => reason === 'wrong answers');
  for (const { answerName, reason, details } of [...failed, ...wrong]) {
    const found = REQUESTS.filter(({ answerNames }) => answerNames.test(answerName));
    // A problem that belongs to no request may concern them all.
    const concerned = found.length > 0 ? found : REQUESTS;
    for (const { name, share } of concerned) {
      const isOther = askedInOtherWays && hasOtherWay(name);
      const inThisWay = isOther ? missing.otherWay : missing.usualWay;
      const tasks = !isOther && share > 0 ? [WHOLE_TRAFFIC.name, name] : [name];
      for (const task of tasks) {
        if (!inThisWay.has(task)) inThisWay.set(task, { reason, details: foreignText(details) });
      }
    }
  }
  return measurements.map((each) => {
    // The ways of the slow queries are checked with questions of their own.
    const isSlowWay = isWayOfOneRequest(each.way) && !isInOtherWay(each);
    const problem =
      !isSlowWay &&
      each.conditions.shop.name === shopName &&
      missing[isInOtherWay(each) ? 'otherWay' : 'usualWay'].get(each.task.name);
    if (!problem || each.missing?.reason === 'left out on purpose') return each;
    return withoutFigures(each, problem);
  });
}
