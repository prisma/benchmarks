import { createHash } from 'node:crypto';
import type pg from 'pg';
import { indexesOf, type SlowCase, slowCasesOf } from './cases.ts';
import { type Client, type ShopServer, startShop, ToolFailed, youngShopOf } from './clients.ts';
import type { FilledShops, FreshDatabase, Size } from './database.ts';
import {
  longestChainOf,
  type QueryLog,
  rowsLookedAtIn,
  type SentStatement,
  startQueryLog,
} from './query-log.ts';
import { type RecordCounts, recordsInAnswer, recordsInRows } from './records.ts';
import {
  type Figures,
  type ForeignText,
  foreignText,
  type Measurement,
  type Missing,
  plainTextOf,
  type Task,
  type Way,
} from './results.ts';
import { describe, missingAfter, type Plan, trackStatements, waitUntilIdle } from './steps.ts';
import {
  type PlannedRequest,
  pathInWay,
  productInOpenCart,
  REQUESTS,
  type RequestKind,
  randomOf,
  SHARE_ADDED_AGAIN,
  type Stock,
  tokenOf,
} from './traffic.ts';

/**
 * How long each answer of PostgreSQL is held back. It has to be longer than an app needs between two statements
 * that don't wait for each other.
 */
const HOLD_MS = 10;
/**
 * How often each request is made before it is counted. A new connection first sends statements of its own. And at
 * the sixth run of a prepared statement, PostgreSQL may change to another plan, which then stays. That takes 6
 * requests on each connection, and a request may use two in turn.
 */
const TIMES_BEFORE = 12;
const TURNS_PER_CASE = TIMES_BEFORE + 2;
/** The other requests and the check of the answers use carts below it. */
const FIRST_CART_OF_SLOW_CASES = 1203;
/** The check of the answers uses lower ones. */
const FIRST_BATCH_COUNTED = 1_000_000;

type TaskSize = NonNullable<Measurement['conditions']['taskSize']>;

interface Case {
  readonly request: RequestKind;
  readonly taskSize?: TaskSize;
  /** If not that of the server. */
  readonly way?: Way;
  /** If not those of the shop. */
  readonly indexes?: SlowCase['indexes'];
  /** Each turn has a cart of its own, because a checkout empties it. */
  next(turn: number): PlannedRequest;
}

/**
 * For each way of a request one case, or one for each kind of cart if the number of queries depends on that, and the
 * cases of the slow queries. Each request is sent as when it is measured alone.
 */
function casesOf(size: Size, client: Client): Case[] {
  const { way, requestsWithOptionOnlyAlone = [], otherWays = {} } = client;
  const post = (path: string, customer: number, status: number): PlannedRequest => {
    return { method: 'POST', path, token: tokenOf(customer), status };
  };
  // The number of items repeats every five carts: 31 has one, 32 two, 35 five, and 36 one again. The check of
  // the answers uses the carts up to 30.
  const withItems = (items: number, turn: number) => 30 + items + 5 * turn;
  const add = (line: number, from: number) => (turn: number) => {
    const customer = from + withItems(1, turn);
    return post(`/cart/${productInOpenCart(size, customer, line)}`, customer, 200);
  };
  const several: Record<string, Omit<Case, 'request'>[]> = {
    'add to cart': [
      {
        taskSize: { name: 'not yet in it', share: 100 * (1 - SHARE_ADDED_AGAIN) },
        next: add(5, 0),
      },
      { taskSize: { name: 'already in it', share: 100 * SHARE_ADDED_AGAIN }, next: add(1, 500) },
    ],
    checkout: (['1 item', '2 items', '3 items', '4 items', '5 items'] as const).map((name, i) => ({
      taskSize: { name, share: 20 },
      next(turn) {
        const cart = withItems(i + 1, turn);
        return post(`/checkout/${cart}`, cart, 201);
      },
    })),
    // This customer has about as many orders as the average. One without any needs fewer queries.
    'my orders': [
      { next: () => ({ method: 'GET', path: '/orders', token: tokenOf(7), status: 200 }) },
    ],
  };
  const stock = { size, nextCart: () => 1, useOpenOrder() {}, nextBatch: () => 1 };
  const everyday = REQUESTS.flatMap((request) => {
    const planned = request.next(stock, randomOf(request.name));
    const cases = (several[request.name] ?? [{ next: () => planned }]).map((each) => ({
      ...{ request, ...each },
    }));
    const withOption = (each: Case, other: Way, firstTurn: number): Case => ({
      ...each,
      next(turn) {
        const usual = each.next(firstTurn + turn);
        return { ...usual, path: pathInWay(usual.path, other) };
      },
    });
    const other = otherWays[request.name];
    return [
      ...cases.map((each) =>
        requestsWithOptionOnlyAlone.includes(request.name) ? withOption(each, way, 0) : each,
      ),
      // With carts that the usual way has not emptied.
      ...(other
        ? cases.map((each) => ({ ...withOption(each, other, TURNS_PER_CASE), way: other }))
        : []),
    ];
  });
  // Without those that differ only in the distance or the rate, because these change no number of queries.
  const slow = new Map(
    slowCasesOf(client)
      .filter(({ shopName }) => shopName === size.name)
      .map((each) => [
        [each.request.name, each.taskSize.name, each.way?.option, each.indexes].join(),
        each,
      ]),
  );
  return [
    ...everyday,
    ...[...slow.values()].map(({ request, taskSize, way: slowWay, indexes }, i): Case => {
      const next = (turn: number) => {
        // No other request has its cart and its batch. Every cart has three items.
        const own = i * TURNS_PER_CASE + turn;
        const ownStock: Stock = {
          ...{ ...stock, nextCart: () => FIRST_CART_OF_SLOW_CASES + 5 * own },
          nextBatch: () => FIRST_BATCH_COUNTED + own,
        };
        return request.next(ownStock, randomOf([request.name, taskSize.name].join()));
      };
      return {
        ...{ request, taskSize, indexes, next },
        ...(slowWay && { way: slowWay }),
      };
    }),
  ];
}

export interface Counted {
  /** Such as `GET /products/1`, or `customers(77, 50)` for a single call. */
  readonly request: string;
  readonly statements: readonly SentStatement[];
  readonly longestChain: number;
  /** Or why they could not be counted. */
  readonly records: CountedRecords | { readonly details: string };
}

interface CountedRecords {
  /** Of each statement. */
  readonly loaded: readonly RecordCounts[];
  readonly inAnswer: RecordCounts;
}

/** Either what was counted, or why it couldn't be. */
export interface CountedCase extends Omit<Case, 'next'> {
  readonly counted?: Counted;
  readonly missing?: Missing;
}

export const caseNameOf = ({ request, way, taskSize, indexes }: Omit<Case, 'next'>) =>
  [...[request.name, way?.option, taskSize?.name], indexes !== 'those of the shop' && indexes]
    .filter(Boolean)
    .join(', ');

/** Lets PostgreSQL report what `countQueries` needs, to all servers that connect to this database later. */
export async function prepareToCount({ url, database }: FreshDatabase): Promise<void> {
  await database.query('create extension if not exists pg_stat_statements');
  await trackStatements(database, 'top');
  const settings = {
    session_preload_libraries: 'auto_explain',
    'auto_explain.log_min_duration': '0',
    'auto_explain.log_analyze': 'on',
    'auto_explain.log_timing': 'off',
    'auto_explain.log_format': 'json',
    // So the plans go to the connection that ran the statement, where the query log reads them.
    'auto_explain.log_level': 'notice',
  };
  const name = new URL(url).pathname.slice(1);
  for (const [setting, value] of Object.entries(settings)) {
    await database.query(`alter database ${name} set ${setting} = '${value}'`);
  }
}

/** How many statements PostgreSQL itself has counted in this database since the last reset. */
async function countedByPostgres(database: pg.Client): Promise<number> {
  const { rows } = await database.query(
    `select coalesce(sum(calls), 0)::int calls from pg_stat_statements
     where dbid = (select oid from pg_database where datname = current_database())
     and query not like '%pg_stat_statements%'`,
  );
  return rows[0].calls;
}

/** The name of each table, by the id with which PostgreSQL says where a column comes from. */
export async function tablesIn(database: pg.Client): Promise<Map<number, string>> {
  const { rows } = await database.query(
    `select oid::int id, relname name from pg_class where relkind = 'r'`,
  );
  return new Map(rows.map(({ id, name }) => [id, name]));
}

const textsOf = (statements: readonly SentStatement[]) =>
  JSON.stringify(statements.map(({ sql }) => sql).sort());

type AskInTurn = (turn: number) => Promise<Pick<Counted, 'request'> & { answer: unknown }>;

const askerOf =
  (one: Case, shop: ShopServer): AskInTurn =>
  async (turn) => {
    const { method, path, token, status } = one.next(turn);
    const reply = await shop.ask(method, path, token);
    if (reply.status !== status) {
      throw new ToolFailed(
        `${method} ${path} answered with ${reply.status} instead of ${status} while its queries were counted: ${JSON.stringify(reply.body)}`,
      );
    }
    return { request: `${method} ${path}`, answer: reply.body };
  };

/**
 * Counts what `ask` makes a process send. That process has to reach its database through `log`, and nothing else may use
 * it meanwhile.
 */
export async function countCase(
  name: string,
  task: Task,
  log: QueryLog,
  database: pg.Client,
  tables: ReadonlyMap<number, string>,
  ask: AskInTurn,
): Promise<Counted> {
  const countRecords = (statements: readonly SentStatement[], answer: unknown) => {
    let what = '';
    try {
      const loaded = statements.map((each) => {
        what = `the rows of this statement: ${each.sql}`;
        return recordsInRows(each, tables);
      });
      what = 'the answer of the server';
      return { loaded, inAnswer: recordsInAnswer(task, answer) };
    } catch (error) {
      const why = error instanceof Error ? error.message : String(error);
      const details = `The records of "${name}" could not be counted. ${why} This was found in ${what}`;
      console.error(`  ${details}`);
      return { details };
    }
  };
  const record = async (turn: number): Promise<Counted> => {
    await database.query('select pg_stat_statements_reset()');
    let asked: Awaited<ReturnType<AskInTurn>> | undefined;
    const statements = await log.record(HOLD_MS, async () => {
      asked = await ask(turn);
    });
    const expected = await countedByPostgres(database);
    if (statements.length !== expected) {
      throw new Error(
        `For "${name}", our query log saw ${statements.length} statements, but PostgreSQL counted ${expected}. So neither number is stored.`,
      );
    }
    const unexplained = statements.find(
      ({ sql, plan }) => !plan && /^\s*(select|insert|update|delete|with)\b/i.test(sql),
    );
    if (unexplained)
      throw new Error(
        `Nobody knows how many rows this statement looked at, because auto_explain of PostgreSQL gave no plan for it: ${unexplained.sql}`,
      );
    return {
      ...{ request: asked?.request ?? '', statements, longestChain: longestChainOf(statements) },
      records: countRecords(statements, asked?.answer),
    };
  };
  for (let turn = 0; turn < TIMES_BEFORE; turn++) await ask(turn);
  const first = await record(TIMES_BEFORE);
  const second = await record(TIMES_BEFORE + 1);
  if (textsOf(first.statements) !== textsOf(second.statements)) {
    throw new Error(
      `"${name}" was asked twice and sent different statements, so there is no single number. First: ${textsOf(first.statements)} Then: ${textsOf(second.statements)}`,
    );
  }
  // If the app stood still for a moment, a statement seems to have waited for another. So a chain can be found
  // too long, but never too short.
  return first.longestChain <= second.longestChain ? first : second;
}

/** Counts the queries of each request. One that fails doesn't keep the others from being counted. */
export async function countQueries(
  shop: ShopServer,
  log: QueryLog,
  { database, size }: FreshDatabase,
): Promise<CountedCase[]> {
  const results: CountedCase[] = [];
  const tables = await tablesIn(database);
  const setIndexes = indexesOf(database);
  /** Set once the server doesn't come to rest any more. Its late statements would be counted for the next request. */
  let stuck: Missing | undefined;
  for (const one of casesOf(size, shop.client)) {
    const { next: _, ...about } = one;
    if (stuck) {
      results.push({ ...about, missing: stuck });
      continue;
    }
    try {
      await setIndexes(one.indexes ?? 'those of the shop');
      const counted = await countCase(
        ...([caseNameOf(one), one.request.name, log, database, tables] as const),
        askerOf(one, shop),
      );
      results.push({ ...about, counted });
    } catch (error) {
      const missing = missingAfter(error);
      console.error(`  ${caseNameOf(one)}: ${plainTextOf(missing.details)}`);
      results.push({ ...about, missing });
      if (!(await waitUntilIdle([shop], { seconds: 5 }))) {
        const details = `Not counted, because the server was still busy 5 seconds after "${caseNameOf(one)}" had failed: ${plainTextOf(missing.details)}`;
        console.error(
          '  The server is still busy, so the remaining requests of this shop are not counted.',
        );
        stuck = { ...missing, details: foreignText(details) };
      }
    }
  }
  await setIndexes('those of the shop');
  return results;
}

const idOf = (sql: string) => createHash('sha256').update(sql).digest('hex').slice(0, 12);

export const figuresOf = ({
  request,
  statements,
  longestChain,
  records,
}: Counted): Pick<Figures, 'queries'> => ({
  queries: {
    request,
    statements: statements.map(({ sql, rowMessages, plan }, i) => ({
      ...{ id: idOf(sql), rowsReturned: rowMessages.length },
      bytesReturned: rowMessages.reduce((sum, { length }) => sum + length, 0),
      ...('loaded' in records && { records: records.loaded[i] ?? {} }),
      ...(plan && { rowsLookedAt: rowsLookedAtIn(plan) }),
    })),
    longestChain,
    ...('loaded' in records
      ? { recordsInAnswer: records.inAnswer }
      : { recordsNotCounted: { details: foreignText(records.details) } }),
  },
});

/** The SQL of what was counted, by the id under which its figures name it. */
export const sqlTextsOf = ({ statements }: Counted): Record<string, ForeignText> =>
  Object.fromEntries(statements.map(({ sql }) => [idOf(sql), foreignText(sql)]));

/** The record of one case, without its figures. */
export function recordOfCounting(
  client: Client,
  plan: Plan,
  version: string,
  shopName: Size['name'],
  { request, taskSize, way, indexes }: Omit<Case, 'next'>,
) {
  const load = { atOnce: 1 };
  const step = { step: 'counting queries' as const, shopName, requests: [request], load };
  const [record] = describe(
    {
      ...{ ...step, seconds: 0, roundTripMs: HOLD_MS },
      ...{ ...(way && { way }), ...(taskSize && { taskSize }), ...(indexes && { indexes }) },
    },
    ...[load, client, plan, version],
  );
  const { serverCores: _cores, serverMemoryGb: _memory, ...conditions } = record.conditions;
  return { ...record, conditions };
}

export interface CountedQueries {
  readonly measurements: Measurement[];
  readonly sqlTexts: Record<string, ForeignText>;
}

/** Counts the queries of a client in both shops, on a server that is there only for that. */
export async function measureQueries(
  client: Client,
  plan: Plan,
  { shops, version }: FilledShops,
): Promise<CountedQueries> {
  const recordOf = (shopName: Size['name'], one: Omit<Case, 'next'>) =>
    recordOfCounting(client, plan, version, shopName, one);
  const without = (missing: Missing): CountedQueries => ({
    measurements: (['grown', 'young'] as const).flatMap((name) =>
      casesOf(plan.sizes[name], client).map((each) => ({
        ...{ ...recordOf(name, each), missing },
      })),
    ),
    sqlTexts: {},
  });
  if (client.installError)
    return without({ reason: 'not installed', details: foreignText(client.installError) });
  const start = new Date().toISOString();
  let log: QueryLog | undefined;
  let shop: ShopServer | undefined;
  try {
    const counted = await shops.grown((grown) =>
      shops.young(async (young) => {
        for (const each of [grown, young]) await prepareToCount(each);
        log = await startQueryLog(grown.url);
        shop = await startShop(client, log.through(grown.url), {
          youngDatabaseUrl: log.through(young.url),
        });
        return {
          grown: await countQueries(shop, log, grown),
          young: await countQueries(youngShopOf(shop), log, young),
        };
      }),
    );
    return {
      measurements: (['grown', 'young'] as const).flatMap((name) =>
        counted[name].map(({ counted: found, missing, ...each }) => ({
          ...{ ...recordOf(name, each), start },
          ...(found ? { figures: figuresOf(found) } : missing && { missing }),
        })),
      ),
      sqlTexts: Object.assign(
        {},
        ...[...counted.grown, ...counted.young].map(({ counted: found }) =>
          found ? sqlTextsOf(found) : {},
        ),
      ),
    };
  } catch (error) {
    const missing = missingAfter(error);
    console.error(`  The queries could not be counted: ${plainTextOf(missing.details)}`);
    return without(missing);
  } finally {
    shop?.stop();
    log?.close();
  }
}
