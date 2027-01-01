import { createHash } from 'node:crypto';
import type pg from 'pg';
import { type Client, type ShopServer, startShop, ToolFailed, youngShopOf } from './clients.ts';
import type { FilledShops, FreshDatabase, Size } from './database.ts';
import {
  longestChainOf,
  type QueryLog,
  rowsLookedAtIn,
  type SentStatement,
  startQueryLog,
} from './query-log.ts';
import type { Measurement, Missing, Queries } from './results.ts';
import { describe, missingAfter, type Plan, trackStatements, waitUntilIdle } from './steps.ts';
import {
  type PlannedRequest,
  productInOpenCart,
  REQUESTS,
  type RequestKind,
  randomOf,
  SHARE_ADDED_AGAIN,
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

type TaskSize = NonNullable<Measurement['conditions']['taskSize']>;

interface Case {
  readonly request: RequestKind;
  readonly taskSize?: TaskSize;
  /** Each turn has a cart of its own, because a checkout empties it. */
  next(turn: number): PlannedRequest;
}

/** One case for each request, or one for each kind of cart if the number of queries depends on that. */
function casesOf(size: Size, pathsAlone: ShopServer['pathsAlone']): Case[] {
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
    checkout: [1, 2, 3, 4, 5].map((items) => ({
      taskSize: { name: items === 1 ? '1 item' : `${items} items`, share: 20 },
      next(turn) {
        const cart = withItems(items, turn);
        return post(`/checkout/${cart}`, cart, 201);
      },
    })),
    // This customer has about as many orders as the average. One without any needs fewer queries.
    'my orders': [
      { next: () => ({ method: 'GET', path: '/orders', token: tokenOf(7), status: 200 }) },
    ],
  };
  const stock = { size, nextCart: () => 1, useOpenOrder() {} };
  return REQUESTS.flatMap((request) => {
    const planned = request.next(stock, randomOf(request.name));
    const path = pathsAlone?.[request.name] ?? planned.path;
    if (several[request.name] && pathsAlone?.[request.name]) {
      throw new Error(
        `This tool has a path of its own for "${request.name}", ${path}, and the counting of queries doesn't know which requests to send there. Add them to casesOf in scripts/shop/queries.ts.`,
      );
    }
    const cases = several[request.name] ?? [{ next: () => ({ ...planned, path }) }];
    return cases.map((each) => ({ request, ...each }));
  });
}

interface Counted {
  /** Such as `GET /products/1`. */
  readonly request: string;
  readonly statements: readonly SentStatement[];
  readonly longestChain: number;
}

/** Either what was counted, or why it couldn't be. */
export interface CountedCase extends Pick<Case, 'request' | 'taskSize'> {
  readonly counted?: Counted;
  readonly missing?: Missing;
}

export const caseNameOf = ({ request, taskSize }: Pick<Case, 'request' | 'taskSize'>) =>
  [request.name, taskSize?.name].filter(Boolean).join(', ');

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

const textsOf = (statements: readonly SentStatement[]) =>
  JSON.stringify(statements.map(({ sql }) => sql).sort());

/** Counts what the server sends for one case. It has to reach its database through `log`, and nothing else may use it meanwhile. */
async function countCase(
  one: Case,
  shop: ShopServer,
  log: QueryLog,
  database: pg.Client,
): Promise<Counted> {
  const name = caseNameOf(one);
  const ask = async (turn: number) => {
    const { method, path, token, status } = one.next(turn);
    const reply = await shop.ask(method, path, token);
    if (reply.status !== status) {
      throw new ToolFailed(
        `${method} ${path} answered with ${reply.status} instead of ${status} while its queries were counted: ${JSON.stringify(reply.body)}`,
      );
    }
  };
  const record = async (turn: number): Promise<Counted> => {
    await database.query('select pg_stat_statements_reset()');
    const statements = await log.record(HOLD_MS, () => ask(turn));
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
    const { method, path } = one.next(turn);
    return { request: `${method} ${path}`, statements, longestChain: longestChainOf(statements) };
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
  /** Set once the server doesn't come to rest any more. Its late statements would be counted for the next request. */
  let stuck: Missing | undefined;
  for (const one of casesOf(size, shop.pathsAlone)) {
    const { request, taskSize } = one;
    const about = { request, ...(taskSize && { taskSize }) };
    if (stuck) {
      results.push({ ...about, missing: stuck });
      continue;
    }
    try {
      results.push({ ...about, counted: await countCase(one, shop, log, database) });
    } catch (error) {
      const missing = missingAfter(error);
      console.error(`  ${caseNameOf(one)}: ${missing.details}`);
      results.push({ ...about, missing });
      if (!(await waitUntilIdle([shop], { seconds: 5 }))) {
        const details = `Not counted, because the server was still busy 5 seconds after "${caseNameOf(one)}" had failed: ${missing.details}`;
        console.error(
          '  The server is still busy, so the remaining requests of this shop are not counted.',
        );
        stuck = { ...missing, details };
      }
    }
  }
  return results;
}

const idOf = (sql: string) => createHash('sha256').update(sql).digest('hex').slice(0, 12);

const figuresOf = ({ request, statements, longestChain }: Counted): { queries: Queries } => ({
  queries: {
    request,
    statements: statements.map(({ sql, rowsReturned, bytesReturned, plan }) => ({
      ...{ id: idOf(sql), rowsReturned, bytesReturned },
      ...(plan && { rowsLookedAt: rowsLookedAtIn(plan) }),
    })),
    longestChain,
  },
});

interface CountedQueries {
  readonly measurements: Measurement[];
  readonly sqlTexts: Record<string, string>;
}

/** Counts the queries of a client in both shops, on a server that is there only for that. */
export async function measureQueries(
  client: Client,
  plan: Plan,
  { shops, version }: FilledShops,
): Promise<CountedQueries> {
  const recordOf = (shopName: Size['name'], { request, taskSize }: Omit<Case, 'next'>) => {
    const load = { atOnce: 1 };
    const step = { step: 'counting queries' as const, shopName, requests: [request], load };
    const [record] = describe(
      { ...step, seconds: 0, roundTripMs: HOLD_MS },
      ...[load, client, plan, version],
    );
    const { serverCores: _cores, serverMemoryGb: _memory, ...conditions } = record.conditions;
    return { ...record, conditions: { ...conditions, ...(taskSize && { taskSize }) } };
  };
  const without = (missing: Missing): CountedQueries => ({
    measurements: (['grown', 'young'] as const).flatMap((name) =>
      casesOf(plan.sizes[name], client.pathsAlone).map((each) => ({
        ...{ ...recordOf(name, each), missing },
      })),
    ),
    sqlTexts: {},
  });
  if (client.installError)
    return without({ reason: 'not installed', details: client.installError });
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
      sqlTexts: Object.fromEntries(
        [...counted.grown, ...counted.young].flatMap(({ counted: found }) =>
          (found?.statements ?? []).map(({ sql }) => [idOf(sql), sql]),
        ),
      ),
    };
  } catch (error) {
    const missing = missingAfter(error);
    console.error(`  The queries could not be counted: ${missing.details}`);
    return without(missing);
  } finally {
    shop?.stop();
    log?.close();
  }
}
