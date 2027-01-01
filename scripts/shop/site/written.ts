/**
 * What a person wrote for the answers. All else in them is worked out from the nights. Change a cause or a better way
 * only after looking at the SQL or the code again, and then change the day on which it was judged, too.
 */
import type { Task, Way } from '../results.ts';

/**
 * Shown on every answer until the limits come from seven real nights, and results may be cited. Before it goes, it needs a
 * last night: otherwise, whoever makes the answers for the trial nights again makes them citable.
 */
export const TRIAL: string | undefined = 'From a trial night. Not to be cited.';

interface TaskText {
  readonly name: string;
  /** What developers call this kind of query. */
  readonly term: string;
  readonly description: string;
  /** In Prisma's documentation. */
  readonly documentation: readonly { readonly text: string; readonly href: string }[];
}

const DOCS = 'https://www.prisma.io/docs/orm';
const relations = { text: 'Relations and joins', href: `${DOCS}/fundamentals/relations-and-joins` };
const reading = { text: 'Reading data', href: `${DOCS}/fundamentals/reading-data` };
const transactions = { text: 'Transactions', href: `${DOCS}/fundamentals/transactions` };
const SESSION = 'It also checks who is logged in.';

/** The names and descriptions of the tasks, for pages and answers. The key is the name in the results and never changes. */
export const TASK_TEXTS: Partial<Record<Task, TaskText>> = {
  'product page': {
    name: 'Product page',
    term: 'One record with several relations',
    description: 'Reads a product with its stored rating, its pictures and its latest 5 reviews.',
    documentation: [relations],
  },
  category: {
    name: 'Category page',
    term: 'Pagination with total count',
    description:
      'Reads 20 products of a category, each with its main picture, and how many there are in the category. A product can be in several categories. The pages are the first three.',
    documentation: [reading],
  },
  'add to cart': {
    name: 'Add to cart',
    term: 'Shopping cart update',
    description: `Reads the product, adds it to the cart or raises its quantity there, and reads the cart. ${SESSION}`,
    documentation: [{ text: 'Writing data', href: `${DOCS}/fundamentals/writing-data` }],
  },
  'my orders': {
    name: 'Order history',
    term: 'Nested relations',
    description: `Reads a customer's latest 10 orders with their items and products, and how many orders the customer has. ${SESSION}`,
    documentation: [relations],
  },
  checkout: {
    name: 'Checkout',
    term: 'Transaction with several writes',
    description: `In one transaction: creates an order with 1 to 5 items, reduces the stock of each product, and empties the cart. ${SESSION}`,
    documentation: [transactions],
  },
  'customers with their latest orders': {
    name: 'Customers with their latest orders',
    term: 'Latest related records of each row',
    description: `Reads 50 customers, each with the latest 3 orders. ${SESSION}`,
    documentation: [relations],
  },
  'customers with what they spent': {
    name: 'Customers with their total spend',
    term: 'Counts and sums of related records',
    description: `Reads 50 customers, each with the number and the sum of their orders. ${SESSION}`,
    documentation: [relations],
  },
  'next order to pack': {
    name: 'Next order to pack',
    term: 'Job queue with SKIP LOCKED',
    description: `Locks the oldest open order that nobody else has locked, and marks it as being packed. ${SESSION}`,
    documentation: [transactions],
  },
  'all orders': {
    name: 'All orders',
    term: 'List with a to-one relation',
    description: `Reads 20 orders, the latest or those before a given one, each with its customer. ${SESSION}`,
    documentation: [relations, reading],
  },
  'order by tracking number': {
    name: 'Order by tracking number',
    term: 'Lookup by an indexed column',
    description: `Finds one order by a column that has an index. ${SESSION}`,
    documentation: [reading],
  },
  'whole traffic': {
    name: 'The whole traffic of the shop',
    term: 'App under load',
    description:
      'Eight everyday tasks of an online shop, mixed as its customers and staff send them.',
    documentation: [],
  },
};

export interface Cause {
  readonly difference: string;
  readonly text: string;
  readonly whose: string;
  readonly judgedOn: string;
  readonly judgedFor: string;
  /** The ids of the SQL that the main ways of Prisma sent then. */
  readonly judgedQueries: readonly string[];
}

const judged = { judgedOn: '2026-12-31', judgedFor: 'Prisma 8.0.1 and Prisma 7.10.1' };
const idsFrom = (text: string) => text.trim().split(/\s+/);

/** From projects/benchmarks-page/spec.md, section 3. */
export const CAUSES: Partial<Record<Task, readonly Cause[]>> = {
  category: [
    {
      difference:
        'The total of the category takes the database longer with Prisma 8 and Prisma 7 than with pg',
      text: 'The documentation of Prisma leads to one filter for the list and its total. To count the products of a category, the database then goes through all products of the shop. It is enough to count the links between products and categories, as the SQL through pg does. The page asks for the list and the total at the same time, so with little traffic its response time hardly shows this. It can show in the maximum, if the database or the connections limit it.',
      whose: 'Prisma 7 and 8 are inefficient',
      ...judged,
      judgedQueries: idsFrom('eddc5914f24c ff67d51cfc83 41361d72d828 8d970070db91 767dce59ee48'),
    },
  ],
  checkout: [
    {
      difference: 'Prisma 8 and Prisma 7 take longer than pg',
      text: 'In a transaction of several steps, each query waits for the one before. Prisma needs these steps, because it has no call that writes to several tables in one query, and no call that takes another amount for each record. Both also send queries that they could avoid. SQL through pg does all of it in one statement.',
      whose: 'Prisma 7 and 8 lack a feature, and are inefficient',
      ...judged,
      judgedQueries: idsFrom(`
        b5521b58a487 a8402858d4f1 ebadba2758e9 40b3bb0d0156 c33f8a73f3cb 2813c2be298c 94c0204662f4 9c44ada11b4b
        aafb3de1baf6 3efb70962f4a 79663c1d3b43 ca6d0a11bff4 f4bf8c244fb9 3702e3936457 70d627fb34fb 6f8b73a9e7f2
        3e7d852faa61 97697d94e0c1 6251e66611e9 c6a4bb3dd842 df3b95b80cf3 5b46b7d9165c 6c4bafa65872
        8f24afbd736e eb446fcad39a 7fdf391e276c 99891a3dc150 46abbb169e0a 56a3265c71ce 4a103e0ee4c8 9b66002ebb25
        7590cc5cb66a 5e251f1c0935 0bf4112dd76c 31e77dce43d4 49d111bdd811 755e4445a864 8d72957a9311 9255e05916e7`),
    },
  ],
  'next order to pack': [
    {
      difference: 'Prisma 8 and Prisma 7 take longer than pg',
      text: 'As the documentation of Prisma leads to it, this takes a transaction of four statements, and each waits for the one before. One update that finds and locks the order in its condition is enough. Prisma has no call for that query in the condition, so the developer has to write it in SQL.',
      whose: 'Prisma 7 and 8 lack a feature',
      ...judged,
      judgedQueries: idsFrom(`
        b5521b58a487 a8402858d4f1 631b1ebac353 6fcf03c0ce94 79663c1d3b43 8f24afbd736e ac8f29447e61 76e19370779c`),
    },
  ],
};

export interface BetterWay {
  readonly way: NonNullable<Way['option']>;
  readonly text: string;
  /** When it is right. */
  readonly only: string;
}

export const WHAT_TO_WRITE: Partial<Record<Task, BetterWay>> = {
  category: {
    way: 'links counted',
    text: 'Count the links between products and categories, and not the products.',
    only: 'Only for a list without any other condition on the product, and only if the same link cannot exist twice. Otherwise, the total is wrong.',
  },
  checkout: {
    way: 'fewer calls',
    text: 'Two creates instead of a nested one, and one update in SQL for all products.',
    only: 'Only if a product cannot stand in an order twice. Otherwise, the stock is reduced by just one of its quantities, without an error. TypeScript does not check the names in the SQL.',
  },
  'next order to pack': {
    way: 'one statement',
    text: 'One update, with the query that locks the order in its condition, written in SQL.',
    only: 'TypeScript does not check the names in the SQL.',
  },
};

export const MACHINE = 'an ordinary virtual machine that shares its processor with other programs';

/** What a result says about an app of the reader. From projects/benchmarks-page/spec.md, "What carries over". */
export const MEANING = {
  queries: 'The number of queries is usually the same in a similar app.',
  distance:
    'Each query that waits for another adds one round trip to the database. So a tool with more of them loses more if your database is further away.',
  littleTraffic:
    'With little traffic, the response time is roughly the same in a similar app under similar conditions, plus the time of your own code.',
  underLoad:
    'Under load, the response time of a similar app is longer, because its requests also wait for your own code on the same CPU core.',
  cpuTime:
    'The CPU time that a tool adds to a request is roughly the same in a similar app on a similar machine.',
  machine:
    'On another machine, the milliseconds and the maximum are others. The difference between the tools in percent stays roughly the same.',
  ownCode:
    'In your app, this difference is smaller than here, because your own code takes the same time with each tool.',
  upperBound: 'The maximum is an upper bound: a real app does more work for each request.',
} as const;

export const NOT_MEASURED = {
  databases: { what: 'other databases', reason: 'no test for it exists yet' },
  orms: { what: 'other ORMs', reason: 'left out on purpose' },
  aloneFar: { what: 'alone at 5 ms', reason: 'single tasks are measured at 1 ms' },
  memory: {
    what: 'the highest memory 5 ms from the database',
    reason: 'this step runs on a server that has already had the maximum at 1 ms',
  },
  memoryOverTime: {
    what: 'memory over an hour and during an export',
    reason: 'no test for it exists yet',
  },
  singleCalls: { what: 'single calls without a web server', reason: 'no test for it exists yet' },
  coldStart: {
    what: 'the time until a new server answers',
    reason: 'no test for it exists yet',
  },
} as const;
