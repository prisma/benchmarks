/** Notes for the readers of the results, beside each figure that holds the wait for PostgreSQL's write-ahead log. projects/benchmarks-page/results.md asks for them. */
import type { KindName } from '../../shop/caller.ts';
import type { Task } from './results.ts';

const WRITING_SHOP_REQUESTS: readonly Task[] = ['add to cart', 'checkout', 'next order to pack'];
const WRITING_CASES: readonly Task[] = [
  'add new products',
  'load a price list',
  'import a customer',
];

/** Whether it is one of the shop's requests that commit, and so wait for the log. The slow queries that write aren't among them. */
export const isWritingShopRequest = (name: string): boolean =>
  WRITING_SHOP_REQUESTS.some((each) => each === name);

export const WRITING_CALLS: readonly KindName[] = [
  ...(['create 1 product', 'update 1 product', 'upsert 1 product', 'delete 1 product'] as const),
  ...(['create 100 products', 'take the next open order'] as const),
];

/** Beside the most requests per second, where only one kind of request is sent, and that kind writes. */
export const noteOnMaximum = (ms: number): string =>
  `A commit in PostgreSQL waits until its write-ahead log (WAL) is on disk. Our database is in memory, so we make each such write take at least ${ms} ms, about as long as on Amazon's standard network disk. With a slower disk, this maximum would be lower, and with a faster one higher. That matters most for tools that leave part of the app server's CPU unused at this maximum, such as \`pg\`.`;

export const noteOnWritingCalls = (ms: number): string =>
  `Each of these calls ends with a commit, which waits until PostgreSQL's write-ahead log (WAL) is on disk. Our database is in memory, so we make each such write take at least ${ms} ms, with every tool. The duration includes this wait. The CPU time doesn't, so it shows better what the tool itself costs.`;

/** Where the time of a request that writes is divided into its parts. `label` is what the text there calls the time that no part explains. */
export const noteOnNotExplained = (ms: number, label: string): string =>
  `${label} includes about ${ms} ms in which the commit waits until PostgreSQL's write-ahead log (WAL) is on disk. PostgreSQL doesn't count that as time of a statement.`;

/** The cases of the slow queries that write, but for the payments, whose table shows no parts of the time. */
export const isWritingCase = (name: string): boolean => WRITING_CASES.some((each) => each === name);

/** Below the table that shows their CPU time and their time in the database. */
export const noteOnWritingCases = (ms: number): string =>
  `${WRITING_CASES.map((name) => `"${name}"`).join(', ')}: each commit waits at least ${ms} ms until PostgreSQL's write-ahead log (WAL) is on disk. Neither the CPU time nor the time in the database includes that. A loop of 100 creates commits 100 times.`;
