/** The patterns that make an app slow, each way in each size. The measurement, the counting of queries and the check use this list. */
import type pg from 'pg';
import type { Client } from './clients.ts';
import { ordersIn, type Size } from './database.ts';
import { foreignText, type Measurement, type Missing, type Task, type Way } from './results.ts';
import {
  type PlannedRequest,
  pathInWay,
  type Random,
  REQUESTS,
  type RequestKind,
  randomOf,
  type Stock,
  tokenOf,
  trackingNumberOf,
} from './traffic.ts';

type Indexes = Measurement['conditions']['indexes'];
type TaskSize = NonNullable<Measurement['conditions']['taskSize']>;

export interface SlowCase {
  /** Its requests ask for this way and this size. */
  readonly request: RequestKind;
  readonly taskSize: TaskSize;
  /** If not that of the server. */
  readonly way?: Way;
  /** The same request in the main way, if its answer has to be the same. */
  readonly sameAs?: RequestKind['next'];
  readonly shopName: Size['name'];
  readonly indexes: Indexes;
  readonly roundTripMs: number;
  readonly perSecond: number;
}

/** So that each tool can carry it in both ways. Prisma 8 needs half a second for the slowest of each. */
const USUAL_RATE = 10;
const RATE_WITHOUT_CUSTOMER_INDEX = 2;
const RATE_WITH_LONG_HISTORIES = 1;

const ORDERS_PER_PAGE = 20;
/** Each has 500 products. */
const USUAL_CATEGORIES = 20;

const upTo = (most: number, random: Random) => 1 + Math.floor(random() * most);

/** The cases that a server does, in both shops. */
export function slowCasesOf({ way: ownWay, slowQueries }: Client): SlowCase[] {
  if (slowQueries === undefined) return [];
  const { slowWaysIn, withoutCustomerIndex } = slowQueries;

  interface Asked {
    readonly task: Task;
    readonly size: TaskSize['name'];
    path(stock: Stock, random: Random): string;
  }
  const requestOf = ({ task, path }: Asked): RequestKind => {
    const usual = REQUESTS.find(({ name }) => name === task);
    if (usual === undefined) throw new Error(`"${task}" is no request of traffic.ts`);
    return {
      ...usual,
      next: (stock, random): PlannedRequest => ({
        ...{ method: 'GET', status: 200, path: path(stock, random) },
        token: tokenOf(upTo(stock.size.customers, random)),
      }),
    };
  };
  const inWay = ({ next, ...request }: RequestKind, way: Way): RequestKind => ({
    ...request,
    next(...given) {
      const planned = next(...given);
      return { ...planned, path: pathInWay(planned.path, way) };
    },
  });
  const caseOf = (asked: Asked, conditions: Partial<SlowCase> = {}): SlowCase => {
    const request = requestOf(asked);
    const { way } = conditions;
    return {
      ...{ request: way ? inWay(request, way) : request, taskSize: { name: asked.size } },
      ...{ shopName: 'grown', indexes: 'those of the shop', roundTripMs: 1 },
      ...{ perSecond: USUAL_RATE, sameAs: request.next },
      ...conditions,
    };
  };

  const customers = (limit: 10 | 50): Asked => ({
    ...{ task: 'customers with their latest orders', size: `${limit} customers` },
    path: ({ size }, random) =>
      `/customers?after=${upTo(size.customers - 50, random)}&limit=${limit}`,
  });
  // The seed puts these after all others.
  const withLongHistories: Asked = {
    ...customers(50),
    size: '50 customers with 1,000 orders each',
    path: ({ size }) => `/customers?after=${size.customers}&limit=50`,
  };
  const rare = { perSecond: RATE_WITHOUT_CUSTOMER_INDEX };
  const long = { perSecond: RATE_WITH_LONG_HISTORIES };
  const betterIndex = { indexes: 'also one on customer and order id' } as const;
  const latestOrders = [
    caseOf(customers(50)),
    caseOf(customers(50), betterIndex),
    caseOf(withLongHistories, long),
    caseOf(withLongHistories, { ...long, ...betterIndex }),
    caseOf(customers(50), rare),
    caseOf(customers(50), {
      ...{ ...rare, indexes: 'without the one on the customer' },
      ...(withoutCustomerIndex && { way: withoutCustomerIndex }),
    }),
  ];
  if (slowWaysIn === undefined || ownWay.role !== 'main') return latestOrders;

  const slowWay = (option: NonNullable<Way['option']>): Way => ({
    ...{ role: 'slow way', option, code: slowWaysIn },
  });
  const loop = { way: slowWay('queries in a loop') };
  const noLimit = { way: slowWay('no limit') };
  const lookups = { way: slowWay('concurrent lookups') };
  const far = { roundTripMs: 5 };
  // It returns more than the main way, so its answer can only be compared with that of another tool.
  const allRows = ({ sameAs: _, ...each }: SlowCase): SlowCase => each;

  const category = (size: '500 products' | '2,000 products', page: '?page=1' | ''): Asked => ({
    ...{ task: 'category', size },
    path: (_, random) =>
      `/categories/${size === '500 products' ? upTo(USUAL_CATEGORIES, random) : USUAL_CATEGORIES + 1}${page}`,
  });
  const allOrders = (limit: 10 | 50): Asked => ({
    ...{ task: 'all orders', size: `${limit} orders` },
    path: ({ size }, random) =>
      `/all-orders?before=${ordersIn(size) + 1 - ORDERS_PER_PAGE * upTo(50, random)}&limit=${limit}`,
  });
  const pages = (['page 2', 'page 1,000'] as const).flatMap((size): SlowCase[] => {
    const page = Number(size.replace(/\D/g, ''));
    const task = 'all orders';
    const main = caseOf({
      ...{ task, size },
      path: (stock) =>
        `/all-orders?before=${ordersIn(stock.size) + 1 - ORDERS_PER_PAGE * (page - 1)}`,
    });
    return [
      main,
      {
        ...caseOf(
          { task, size, path: () => `/all-orders?page=${page}` },
          { way: slowWay('offset') },
        ),
        sameAs: main.request.next,
      },
    ];
  });
  const withTrackingNumber = (shopName: Size['name']): SlowCase[] => {
    const asked: Asked = {
      task: 'order by tracking number',
      size: shopName === 'young' ? '50,000 orders' : '550,000 orders',
      path: ({ size }, random) =>
        `/tracking/${trackingNumberOf(upTo(ordersIn(size) - size.openOrders, random))}`,
    };
    return [
      caseOf(asked, { shopName }),
      caseOf(asked, { shopName, indexes: 'without the one on the tracking number' }),
    ];
  };
  return [
    ...latestOrders,
    caseOf(customers(10)),
    caseOf(customers(10), loop),
    caseOf(customers(50), loop),
    caseOf(customers(50), far),
    caseOf(customers(50), { ...loop, ...far }),
    allRows(caseOf(customers(50), noLimit)),
    allRows(caseOf(withLongHistories, { ...noLimit, ...long })),
    ...(['500 products', '2,000 products'] as const).flatMap((size) => [
      caseOf(category(size, '?page=1')),
      allRows(caseOf(category(size, ''), noLimit)),
    ]),
    ...pages,
    caseOf(allOrders(10)),
    caseOf(allOrders(10), lookups),
    caseOf(allOrders(50)),
    caseOf(allOrders(50), lookups),
    caseOf(allOrders(50), far),
    caseOf(allOrders(50), { ...lookups, ...far }),
    ...withTrackingNumber('young'),
    ...withTrackingNumber('grown'),
  ];
}

interface IndexChange {
  readonly make: string;
  readonly undo: string;
}
// The names are those that PostgreSQL gives to the indexes of shop/schema.sql.
const CUSTOMER_INDEX = 'index "Order_customerId_idx"';
const TRACKING_INDEX = 'index "Order_trackingNumber_idx"';
const INDEX_CHANGES: Readonly<Record<Indexes, IndexChange | undefined>> = {
  'those of the shop': undefined,
  'without the one on the customer': {
    make: `drop ${CUSTOMER_INDEX}`,
    undo: `create ${CUSTOMER_INDEX} on "Order" ("customerId")`,
  },
  'also one on customer and order id': {
    make: 'create index order_customer_and_id on "Order" ("customerId", id)',
    undo: 'drop index order_customer_and_id',
  },
  'without the one on the tracking number': {
    make: `drop ${TRACKING_INDEX}`,
    undo: `create ${TRACKING_INDEX} on "Order" ("trackingNumber")`,
  },
};

/**
 * Gives one copy of a shop the indexes that a case needs. Call it with 'those of the shop' before anything else uses
 * that copy.
 */
export function indexesOf(database: Pick<pg.Client, 'query'>): (wanted: Indexes) => Promise<void> {
  let present: Indexes = 'those of the shop';
  return async (wanted) => {
    if (wanted === present) return;
    const [old, change] = [INDEX_CHANGES[present], INDEX_CHANGES[wanted]];
    if (old) await database.query(old.undo);
    present = 'those of the shop';
    if (change) await database.query(change.make);
    present = wanted;
  };
}

/** What the check asks about the cases of a server. */
export interface SlowQuestion {
  /** Such as `GET /customers?after=7&limit=10&way=queries-in-a-loop`. */
  readonly name: string;
  readonly task: Task;
  readonly way: Way;
  readonly asked: PlannedRequest;
  /** What the first client is asked for the right answer. */
  readonly rightAnswer: PlannedRequest;
}

const TIMES_ASKED = 2;

/** Each way in each size, in a shop with the usual indexes, because an index must not change an answer. */
export function slowQuestionsOf(client: Client, size: Size): SlowQuestion[] {
  const stock: Stock = { size, nextCart: () => 1, useOpenOrder() {} };
  const all = slowCasesOf(client).flatMap(({ request, taskSize, way = client.way, sameAs }) =>
    Array.from({ length: TIMES_ASKED }, (_, turn): SlowQuestion => {
      const plan = (next: RequestKind['next']) =>
        next(stock, randomOf([request.name, taskSize.name, turn].join()));
      const asked = plan(request.next);
      return {
        ...{ name: `${asked.method} ${asked.path}`, task: request.name, way, asked },
        rightAnswer: sameAs ? plan(sameAs) : asked,
      };
    }),
  );
  return [...new Map(all.map((each) => [each.name, each])).values()];
}

export const isSlowCase = ({ step, conditions: { taskSize } }: Measurement): boolean =>
  step === 'slow queries' || (taskSize !== undefined && taskSize.share === undefined);

interface SlowProblem {
  readonly question: SlowQuestion;
  readonly reason: Missing['reason'];
  readonly details: string;
}

/** Removes the figures of every case whose way gave a wrong answer, in all sizes. */
export const withoutWrongCases = (
  measurements: readonly Measurement[],
  problems: readonly SlowProblem[],
): Measurement[] =>
  measurements.map((each) => {
    const found = problems.find(
      ({ question: { task, way } }) =>
        isSlowCase(each) && each.task.name === task && each.way.option === way.option,
    );
    if (found === undefined) return each;
    const { figures: _figures, missing: _missing, ...about } = each;
    const { reason, details } = found;
    return { ...about, missing: { reason, details: foreignText(details) } };
  });
