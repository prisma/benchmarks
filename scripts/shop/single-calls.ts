/** The calls of shop/caller.ts, which are made without a web server: their answers, their time and their queries. */
import { createInterface } from 'node:readline';
import type pg from 'pg';
import {
  type Called,
  type Command,
  type KindName,
  type Reply,
  type ShopOfCalls,
  skuToDelete,
  type Timed,
} from '../../shop/caller.ts';
import type { Answers } from '../check.ts';
import { start } from '../processes.ts';
import { type Problem, problemsOf, type Unexpected } from './answers.ts';
import {
  type Client,
  type Limits,
  LONGEST_ERROR,
  REQUEST_TIMEOUT_SECONDS,
  ToolFailed,
  watchMemoryOf,
} from './clients.ts';
import { countsOf } from './counts.ts';
import type { FilledShops, FreshDatabase, MeasuredDatabase, Size } from './database.ts';
import { measureRoundTrip } from './network.ts';
import {
  type CountedQueries,
  countCase,
  figuresOf,
  prepareToCount,
  recordOfCounting,
  sqlTextsOf,
  tablesIn,
} from './queries.ts';
import { startQueryLog } from './query-log.ts';
import {
  foreignText,
  type Measurement,
  type Missing,
  plainTextOf,
  SINGLE_CALLS,
  withoutFigures,
} from './results.ts';
import { withMemoryLimit } from './server-slice.ts';
import {
  CONNECTIONS,
  describe,
  failuresIn,
  missingAfter,
  type Plan,
  singleStepsOf,
  TooManyFailed,
} from './steps.ts';
import { coreBusyMs, cpuReaderOf, stolenMs } from './usage.ts';

/** The process of a client that makes the calls. */
export interface Caller {
  ask(call: KindName, n: number): Promise<Called>;
  measure(command: Extract<Command, { kinds: unknown }>): Promise<Timed>;
  /** Whether it still runs. */
  isRunning(): boolean;
  stop(): void;
}

/** Nothing if the line isn't a reply, such as what a tool writes for its developers. */
function replyIn<T>(line: string): Reply<T> | undefined {
  try {
    const reply: unknown = JSON.parse(line);
    const isReply =
      typeof reply === 'object' && reply !== null && ('result' in reply || 'error' in reply);
    return isReply ? (reply as Reply<T>) : undefined;
  } catch {
    return undefined;
  }
}

export function startCaller(
  { name, singleCalls }: Client,
  databaseUrl: string,
  { customers, products }: Size,
  limits?: Limits,
): Caller {
  if (singleCalls === undefined) throw new Error(`${name} has no process for single calls.`);
  process.env['SHOP_DATABASE_URL'] = databaseUrl;
  process.env['SHOP_OF_CALLS'] = JSON.stringify({ customers, products } satisfies ShopOfCalls);
  const { command } = singleCalls;
  // Not awaited, because its count begins long before the program could need much memory.
  const errorOf = watchMemoryOf(limits);
  const { stdin, stdout, ended, failure, stop } = start(
    `The single calls of ${name}`,
    limits?.cores ?? [],
    limits ? [...withMemoryLimit(limits.memoryGb), ...command] : command,
  );
  // Whoever waits for a reply hears that the process is gone.
  stdin.on('error', () => {});
  let isRunning = true;
  const end = ended.then(async (how) => {
    isRunning = false;
    const message = failure(how ?? 'ended by itself').message.slice(-LONGEST_ERROR);
    return (await errorOf)(how ?? '', message);
  });
  const replies = createInterface({ input: stdout })[Symbol.asyncIterator]();
  let broken: ToolFailed | undefined;
  /** Without this, each later command would get the reply of the one before, also one that is here already. */
  const giveUp = (why: string) => {
    broken = new ToolFailed(`${name} ${why}`);
    stop();
    return broken;
  };
  async function obey<T>(command: Command, seconds: number): Promise<T> {
    if (broken) throw broken;
    stdin.write(`${JSON.stringify(command)}\n`);
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(giveUp(`did not finish ${JSON.stringify(command)} in time`));
      }, seconds * 1000);
    });
    try {
      const line = await Promise.race([replies.next(), late]);
      if (line.done) throw await end;
      const reply = replyIn<T>(line.value);
      if (reply === undefined)
        throw giveUp(`wrote something else than a reply: ${line.value.slice(0, LONGEST_ERROR)}`);
      if ('error' in reply) throw new ToolFailed(reply.error);
      return reply.result;
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    ask: (call, n) => obey({ call, n }, REQUEST_TIMEOUT_SECONDS),
    measure: (command) => obey(command, command.seconds + 3 * REQUEST_TIMEOUT_SECONDS),
    isRunning: () => isRunning && !broken,
    stop,
  };
}

/** Puts products into the shop that nothing else uses, so that each can be deleted. */
async function addProductsToDelete(database: pg.Client, count: number): Promise<void> {
  await database.query(
    `insert into "Product" (sku, name, description, "priceCents", stock, attributes)
     select $1 || n, 'Product to delete', repeat('What a customer reads about this product. ', 12), 100, 0, '{}'
     from generate_series(0, $2::int - 1) n`,
    [skuToDelete(0).slice(0, -1), count],
  );
  await database.query('vacuum analyze "Product"');
}

const TIMES_ASKED = 4;
const STORED = 'the stored products and orders';
const questionNameOf = (name: KindName, n: number) => `${name}, call ${n}`;

/** Without its id and its time, if these are new. They differ between tools that number new rows in another way. */
function withoutNewValues(answer: unknown): unknown {
  if (typeof answer !== 'object' || answer === null || !('createdAt' in answer)) return answer;
  const { id, createdAt, ...rest } = answer as { id?: unknown; createdAt: string };
  const isNew = Math.abs(Date.now() - Date.parse(createdAt)) < 60_000;
  return isNew ? { ...rest, hasId: typeof id === 'number' } : answer;
}

/** The answers to some calls of each kind, and what they stored. Use a shop that nothing has changed. */
export async function singleAnswersOf(
  caller: Caller,
  { database }: FreshDatabase,
): Promise<Answers> {
  await addProductsToDelete(database, TIMES_ASKED);
  const answers: Answers = {};
  for (const name of SINGLE_CALLS) {
    for (let n = 0; n < TIMES_ASKED; n++) {
      answers[questionNameOf(name, n)] = await caller.ask(name, n).then(
        ({ answer }) => withoutNewValues(answer),
        (error: unknown): Unexpected => {
          if (!(error instanceof ToolFailed)) throw error;
          return { unexpected: true, reason: 'the tool failed', details: error.message };
        },
      );
    }
  }
  const { rows } = await database.query(
    `select
      (select json_agg(p order by sku) from (
        select sku, name, description, "priceCents", stock, attributes, "reviewCount" from "Product"
      ) p) products,
      (select json_agg(id order by id) from "Order" where status = 'packing') packing,
      (select count(*) from "Order") orders, (select count(*) from "Customer") customers`,
  );
  answers[STORED] = rows[0];
  return answers;
}

/** The problems with a client's single calls. */
export const singleProblemsOf = async (
  caller: Caller,
  fresh: FreshDatabase,
  expected: Answers,
): Promise<Problem[]> => problemsOf(expected, await singleAnswersOf(caller, fresh));

/** Removes the figures of each kind of call that was answered wrongly, and of all if they stored something wrong. */
export const withoutWrongCalls = (
  measurements: readonly Measurement[],
  problems: readonly Problem[],
): Measurement[] =>
  measurements.map((each) => {
    const name = SINGLE_CALLS.find((one) => one === each.task.name);
    const problem =
      name &&
      problems.find(
        ({ answerName }) => answerName === STORED || answerName.startsWith(`${name}, call `),
      );
    if (!problem) return each;
    const { reason, details } = problem;
    return withoutFigures(each, { reason, details: foreignText(details) });
  });

/**
 * In each of the two ways, so that no tool runs out of rows, and the fastest doesn't fill the memory in which PostgreSQL
 * keeps its files. A tool that gets there before its seconds are over stops earlier.
 */
const MOST_CALLS: Partial<Record<KindName, number>> = {
  'create 1 product': 100_000,
  'upsert 1 product': 100_000,
  'create 100 products': 1_000,
  // These get slower with each call, because the next ones pass the rows that are gone. So with ten under way, all tools
  // make as many. One at a time, each call waits for PostgreSQL's log, and no tool makes this many in the time that it has.
  // A fast one then makes more of them than a slow one, which changes its median by under 3%.
  'delete 1 product': 5_000,
  'take the next open order': 5_000,
};
const mostCallsOf = (name: KindName) => MOST_CALLS[name] ?? 10_000_000;
const SHARE_IN_WARM_UP = 0.2;

interface MeasuringOptions {
  readonly client: Client;
  readonly caller: Caller;
  readonly database: MeasuredDatabase;
  readonly fresh: FreshDatabase;
  /** The core on which this process runs. */
  readonly loadCore: number;
  readonly plan: Plan;
}

/** All kinds in turn as a warm-up, and then each by itself in both ways, in a random order, with nothing added to the round trip. */
export async function measureSingleCalls({
  client,
  caller,
  database,
  fresh,
  loadCore,
  plan,
}: MeasuringOptions): Promise<Measurement[]> {
  const readDatabase = cpuReaderOf(database.pid);
  const rows = fresh.database;
  const warmUpCallsOf = (name: KindName) => mostCallsOf(name) * SHARE_IN_WARM_UP;
  await addProductsToDelete(
    rows,
    2 * mostCallsOf('delete 1 product') + warmUpCallsOf('delete 1 product'),
  );
  await rows.query('checkpoint');
  database.network.setRoundTrip(0);
  const failedWarmUp = await caller
    .measure({
      kinds: SINGLE_CALLS.map((name) => ({ name, from: 0, most: warmUpCallsOf(name) })),
      ...{ atOnce: CONNECTIONS, seconds: plan.singleWarmUpSeconds },
    })
    .then(
      () => undefined,
      (error: unknown) => {
        if (!(error instanceof ToolFailed)) throw error;
        console.error(`  The warm-up of the single calls: ${error.message}`);
        return missingAfter(error);
      },
    );
  const measurements: Measurement[] = [];
  for (const planned of singleStepsOf(plan, client)) {
    const [about] = describe(planned, planned.load, client, plan, database.version);
    const name = about.task.name as KindName;
    const { atOnce } = planned.load;
    // No two calls may store or delete the same product.
    const from = warmUpCallsOf(name) + (atOnce === 1 ? 0 : mostCallsOf(name));
    // The warm-up has no record of its own that could say so.
    if (failedWarmUp) {
      measurements.push({ ...about, missing: failedWarmUp });
      continue;
    }
    if (!caller.isRunning()) {
      const details = foreignText('The process had ended in an earlier step.');
      measurements.push({ ...about, missing: { reason: 'not measured', details } });
      continue;
    }
    // As between the steps of a server.
    await rows.query('vacuum (index_cleanup on)');
    const before = await measureRoundTrip(rows);
    const read = () => ({
      ...{ database: readDatabase(), stolen: stolenMs(), onLoadCore: coreBusyMs(loadCore) },
      own: process.cpuUsage(),
    });
    const first = read();
    const start = new Date().toISOString();
    try {
      const timed = await caller.measure({
        kinds: [{ name, from, most: mostCallsOf(name) }],
        ...{ atOnce, seconds: planned.seconds },
      });
      const last = read();
      const own = process.cpuUsage(first.own);
      const { durations, failed: failures, firstFailure, passedMs, cpuMs } = timed;
      const failed = failuresIn({
        kind: durations.map(() => 0),
        failedKinds: Array.from({ length: failures }, () => 0),
        firstFailure,
      });
      if (failed instanceof TooManyFailed) throw failed;
      if (durations.length === 0) throw new Error('No call was made.');
      measurements.push({
        ...{ ...about, start },
        figures: {
          perSecond: (durations.length * 1000) / passedMs,
          ...(failed && { failedRequests: failed }),
          responseTimes: countsOf(durations),
          cpuMsPerRequest: cpuMs / durations.length,
          machine: {
            busyCores: {
              server: cpuMs / passedMs,
              database: (last.database - first.database) / passedMs,
              loadGenerator: (own.user + own.system) / 1000 / passedMs,
              onLoadCore: (last.onLoadCore - first.onLoadCore) / passedMs,
            },
            stolenCores: (last.stolen - first.stolen) / passedMs,
            measuredRoundTripMs: [before, await measureRoundTrip(rows)],
          },
        },
      });
    } catch (error) {
      const missing = missingAfter(error);
      console.error(`  ${name}, ${atOnce} at once: ${plainTextOf(missing.details)}`);
      measurements.push({ ...about, start, missing });
    }
  }
  return measurements;
}

/** Counts the queries of each kind of call in both shops, each shop with a process of its own. */
export async function countSingleCalls(
  client: Client,
  plan: Plan,
  { shops, version }: FilledShops,
): Promise<CountedQueries> {
  const measurements: Measurement[] = [];
  const sqlTexts: Record<string, ReturnType<typeof foreignText>> = {};
  if (client.singleCalls === undefined) return { measurements, sqlTexts };
  for (const shopName of ['grown', 'young'] as const) {
    const steps = singleStepsOf(plan, client, [1]);
    const recordOf = ({ requests: [request], way }: (typeof steps)[number]) => {
      if (request === undefined) throw new Error('A single call has no name.');
      return recordOfCounting(client, plan, version, shopName, { request, ...(way && { way }) });
    };
    const withoutAll = (missing: Missing) =>
      measurements.push(...steps.map((each) => ({ ...recordOf(each), missing })));
    if (client.installError) {
      withoutAll({ reason: 'not installed', details: foreignText(client.installError) });
      continue;
    }
    await shops[shopName](async (fresh) => {
      const ofShop: Measurement[] = [];
      await prepareToCount(fresh);
      const log = await startQueryLog(fresh.url);
      const caller = startCaller(client, log.through(fresh.url), fresh.size);
      try {
        await addProductsToDelete(fresh.database, 100);
        const tables = await tablesIn(fresh.database);
        for (const each of steps) {
          const about = { ...recordOf(each), start: new Date().toISOString() };
          const name = about.task.name as KindName;
          try {
            const counted = await countCase(name, name, log, fresh.database, tables, (turn) =>
              caller.ask(name, turn).then(({ call, answer }) => ({ request: call, answer })),
            );
            ofShop.push({ ...about, figures: figuresOf(counted) });
            Object.assign(sqlTexts, sqlTextsOf(counted));
          } catch (error) {
            const missing = missingAfter(error);
            console.error(`  ${name}: ${plainTextOf(missing.details)}`);
            ofShop.push({ ...about, missing });
          }
        }
        measurements.push(...ofShop);
      } finally {
        caller.stop();
        log.close();
      }
    }).catch((error: unknown) => {
      const missing = missingAfter(error);
      console.error(`  The single calls could not be counted: ${plainTextOf(missing.details)}`);
      withoutAll(missing);
    });
  }
  return { measurements, sqlTexts };
}
