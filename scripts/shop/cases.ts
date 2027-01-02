/** The patterns that make an app slow, each way in each size. The measurement, the counting of queries and the check use this list. */
import { dirname } from 'node:path';
import type pg from 'pg';
import type { Client } from './clients.ts';
import { ordersIn, type Size } from './database.ts';
import {
  foreignText,
  isSlowCase,
  type Measurement,
  type Missing,
  type Task,
  type Way,
  withoutFigures,
} from './results.ts';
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
  /** Enough answers for a p95. */
  readonly hasManyAnswers?: true;
  /** It adds or changes rows, so it comes after those that only read, and every tool warms up with as many requests. */
  readonly writes?: { readonly warmUpRequests: number };
  /** Requests that other customers send meanwhile. What the case does to these is its result. */
  readonly beside?: { readonly request: RequestKind; readonly perSecond: number };
}

const USUAL_RATE = 10;
/**
 * For the cases without the index on the customer and with long histories, both ways and with every tool. Prisma 8
 * needs half a second for the slowest of them, and two at once would make each other slower.
 */
const LOW_RATE = 1;
/**
 * For a price list of 100 products and for the sales of 30 days, both ways and with every tool. A loop takes longer than
 * the tenth of a second between two requests, and Prisma 8 needs about that much CPU time to add up 30 days in the app.
 */
const RATE_OF_LONG_CASES = 5;
/**
 * For adding 100 products, both ways and with every tool. In a loop, each of them also waits for PostgreSQL's log, so the
 * loop takes about a quarter of a second, and two at once would make each other slower.
 */
const RATE_OF_ADDING_100_PRODUCTS = 3;
/**
 * How many requests warm up a case that writes. With as many as possible, a fast tool would store many times more rows than
 * a slow one, and then work in larger tables. The slowest needs about 5 seconds for them.
 */
const WARM_UP_REQUESTS = { small: 500, large: 100, payments: 150 };

const ORDERS_PER_PAGE = 20;
/** Each has 500 products. */
const USUAL_CATEGORIES = 20;

const upTo = (most: number, random: Random) => 1 + Math.floor(random() * most);

/** The day after the last order of the seed, so that the days before it have orders. */
const END_OF_SALES = '2026-12-31';

/** The cases that a server does, in both shops. */
export function slowCasesOf({ way: ownWay, slowQueries }: Client): SlowCase[] {
  if (slowQueries === undefined) return [];
  const { slowWaysIn, withoutCustomerIndex, idsFirst, ordersInSql, fasterWritesIn } = slowQueries;

  interface Asked {
    readonly task: Task;
    readonly size: TaskSize['name'];
    path(stock: Stock, random: Random): string;
    /** If it isn't a `GET`. */
    readonly post?: { readonly status: 200 | 201 };
  }
  const requestOf = ({ task, path, post }: Asked): RequestKind => ({
    // The tasks that exist only for a pattern are no requests of traffic.ts.
    ...(REQUESTS.find(({ name }) => name === task) ?? {
      ...{ name: task, version: 1, share: 0, answerNames: /^$/ },
    }),
    next: (stock, random): PlannedRequest => ({
      ...{ method: post ? 'POST' : 'GET', status: post?.status ?? 200, path: path(stock, random) },
      token: tokenOf(upTo(stock.size.customers, random)),
    }),
  });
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
      ...{ request: way?.option ? inWay(request, way) : request, taskSize: { name: asked.size } },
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
  const seldom = { perSecond: LOW_RATE };
  const betterIndex = { indexes: 'also one on customer and order id' } as const;
  const latestOrders = [
    caseOf(customers(50)),
    caseOf(customers(50), betterIndex),
    caseOf(withLongHistories, seldom),
    caseOf(withLongHistories, { ...seldom, ...betterIndex }),
    caseOf(customers(50), seldom),
    caseOf(customers(50), {
      ...{ ...seldom, indexes: 'without the one on the customer' },
      ...(withoutCustomerIndex && { way: withoutCustomerIndex }),
    }),
  ];
  // `relationJoins` changes nothing about the other patterns.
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
    const byNumber = (way: Way): SlowCase => ({
      ...caseOf({ task, size, path: () => `/all-orders?page=${page}` }, { way }),
      sameAs: main.request.next,
    });
    return [main, byNumber(slowWay('offset')), ...(idsFirst ? [byNumber(idsFirst)] : [])];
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

  // The five tasks that exist only for a pattern.
  const usual: Way = { role: 'main', code: `${dirname(ownWay.code)}/more-calls.ts` };
  /** The usual way of a task in both sizes, and the other one beside it. */
  const bothWays = (
    [small, large]: readonly [Asked, Asked],
    other: Way | undefined,
    { hasManyQueries = false, rateOfLarge = USUAL_RATE } = {},
  ): SlowCase[] => {
    const inBothWays = (asked: Asked, more: Partial<SlowCase>) => {
      const conditions = {
        ...more,
        ...(asked.post && {
          writes: { warmUpRequests: WARM_UP_REQUESTS[asked === small ? 'small' : 'large'] },
        }),
      };
      return [usual, other].flatMap((way) => (way ? [caseOf(asked, { ...conditions, way })] : []));
    };
    const withP95 = (each: SlowCase): SlowCase =>
      each.way === usual ? { ...each, hasManyAnswers: true } : each;
    return [
      ...inBothWays(small, {}).map(withP95),
      ...inBothWays(large, { perSecond: rateOfLarge }).map(withP95),
      ...(hasManyQueries ? inBothWays(large, { perSecond: rateOfLarge, ...far }) : []),
    ];
  };
  const withRows = (
    task: Task,
    size: TaskSize['name'],
    page: string,
    status: 200 | 201 = 201,
  ): Asked => ({
    ...{ task, size, post: { status } },
    path: (stock) => `/${page}?count=${size.replace(/\D/g, '')}&batch=${stock.nextBatch()}`,
  });
  const sales = (size: '7 days' | '30 days'): Asked => ({
    ...{ task: 'sales by day', size },
    path: () => `/sales?days=${size.replace(/\D/g, '')}&until=${END_OF_SALES}`,
  });
  const fasterWrite = (option: NonNullable<Way['option']>): Way | undefined =>
    fasterWritesIn === undefined
      ? undefined
      : { role: 'faster option', option, code: fasterWritesIn };
  const productPage = REQUESTS.find(({ name }) => name === 'product page') as RequestKind;
  const payments = ([10, 50] as const).flatMap((perSecond) =>
    [usual, slowWay('payment in the transaction')].map((way): SlowCase => {
      const { request, ...one } = caseOf(
        {
          ...{ task: 'check out with a payment', size: `${perSecond} checkouts per second` },
          ...{ path: (stock) => `/paid-checkout/${stock.nextCart()}`, post: { status: 201 } },
        },
        {
          way,
          perSecond,
          writes: { warmUpRequests: WARM_UP_REQUESTS.payments },
          beside: { request: productPage, perSecond: 10 },
        },
      );
      const ofOwner =
        (next: RequestKind['next']): RequestKind['next'] =>
        (stock, random) => {
          const planned = next(stock, random);
          const cart = Number(/\d+/.exec(planned.path)?.[0]);
          return { ...planned, token: tokenOf(1 + ((cart - 1) % stock.size.customers)) };
        };
      return {
        ...{ ...one, request: { ...request, next: ofOwner(request.next) } },
        ...(one.sameAs && { sameAs: ofOwner(one.sameAs) }),
      };
    }),
  );
  return [
    ...latestOrders,
    caseOf(customers(10)),
    caseOf(customers(10), loop),
    caseOf(customers(50), loop),
    caseOf(customers(50), far),
    caseOf(customers(50), { ...loop, ...far }),
    allRows(caseOf(customers(50), noLimit)),
    allRows(caseOf(withLongHistories, { ...noLimit, ...seldom })),
    // With the index that the SQL needs. The loop isn't the slower way with every tool here.
    ...[loop, ...(ordersInSql ? [{ way: ordersInSql }] : [])].map((way) =>
      caseOf(withLongHistories, { ...way, ...seldom, ...betterIndex }),
    ),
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
    ...bothWays([sales('7 days'), sales('30 days')], slowWay('adding up in the app'), {
      rateOfLarge: RATE_OF_LONG_CASES,
    }),
    ...bothWays(
      [
        withRows('add new products', '10 products', 'products'),
        withRows('add new products', '100 products', 'products'),
      ],
      slowWay('creates in a loop'),
      { hasManyQueries: true, rateOfLarge: RATE_OF_ADDING_100_PRODUCTS },
    ),
    ...bothWays(
      [
        withRows('load a price list', '10 products', 'price-list', 200),
        withRows('load a price list', '100 products', 'price-list', 200),
      ],
      fasterWrite('one SQL statement'),
      { hasManyQueries: true, rateOfLarge: RATE_OF_LONG_CASES },
    ),
    ...bothWays(
      [
        withRows('import a customer', '2 orders', 'customers'),
        withRows('import a customer', '20 orders', 'customers'),
      ],
      fasterWrite('three creates'),
      { hasManyQueries: true },
    ),
    ...payments,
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
  /** Under which its right answer is found. */
  readonly nameOfRightAnswer: string;
}

/** Without the numbers of carts and batches, because each way needs its own, also with the same tool. */
const questionNameOf = ({ method, path }: PlannedRequest) =>
  `${method} ${path.replace(/batch=\d+/, 'batch=…').replace(/paid-checkout\/\d+/, 'paid-checkout/…')}`;

/** Two price lists then change the same products of the shop. */
const BATCHES_APART = 200;
/** The first of the carts that the questions use up. */
const FIRST_CART_ASKED = 2001;

const TIMES_ASKED = 2;

/** Each way in each size, in a shop with the usual indexes, because an index must not change an answer. */
export function slowQuestionsOf(client: Client, size: Size): SlowQuestion[] {
  let batches = 0;
  let carts = FIRST_CART_ASKED;
  const stock: Stock = {
    ...{ size, useOpenOrder() {}, nextCart: () => carts++ },
    nextBatch: () => BATCHES_APART * ++batches,
  };
  // What is stored by one that writes would be in the answers of those that read.
  const readingFirst = slowCasesOf(client).sort(
    (a, b) => Number(a.writes !== undefined) - Number(b.writes !== undefined),
  );
  const all = readingFirst.flatMap(({ request, taskSize, way = client.way, sameAs, beside }) =>
    Array.from({ length: TIMES_ASKED }, (_, turn): SlowQuestion => {
      // A payment that is refused must leave nothing behind.
      const isRefused = beside !== undefined && turn === 1;
      const plan = (next: RequestKind['next']): PlannedRequest => {
        const planned = next(stock, randomOf([request.name, taskSize.name, turn].join()));
        if (!isRefused) return planned;
        const { path } = planned;
        return {
          ...planned,
          status: 402,
          path: `${path}${path.includes('?') ? '&' : '?'}card=refused`,
        };
      };
      const asked = plan(request.next);
      const rightAnswer = sameAs ? plan(sameAs) : asked;
      return {
        ...{ name: questionNameOf(asked), task: request.name, way, asked, rightAnswer },
        nameOfRightAnswer: questionNameOf(rightAnswer),
      };
    }),
  );
  return [...new Map(all.map((each) => [each.name, each])).values()];
}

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
        isSlowCase(each) &&
        each.way.option === way.option &&
        (each.task.name === task ||
          // The product pages say what these checkouts do to others.
          (each.step === 'payments beside product pages' && task === 'check out with a payment')),
    );
    if (found === undefined) return each;
    const { reason, details } = found;
    return withoutFigures(each, { reason, details: foreignText(details) });
  });
