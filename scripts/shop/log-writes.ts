/** What to say where the wait for PostgreSQL's write-ahead log is a part of a figure, as projects/benchmarks-page/results.md asks. */
import type { KindName } from '../../shop/caller.ts';
import type { Task } from './results.ts';

const WRITING_TASKS: readonly Task[] = ['add to cart', 'checkout', 'next order to pack'];
/** The requests of the shop that commit, and so wait for the log. */
export const isWritingTask = (name: string): boolean => WRITING_TASKS.some((each) => each === name);

export const WRITING_CALLS: readonly KindName[] = [
  ...(['create 1 product', 'update 1 product', 'upsert 1 product', 'delete 1 product'] as const),
  ...(['create 100 products', 'take the next open order'] as const),
];

/** Beside the maximum of a request alone that writes. */
export const noteOnMaximum = (ms: number): string =>
  `We make PostgreSQL wait ${ms} ms each time it makes its write-ahead log (WAL) safe, about as long as on Amazon's standard network disk. A slower disk lowers this maximum and a faster one raises it, most for a tool whose own processor core isn't full, such as \`pg\`.`;

/** Beside the duration of a single call that writes. */
export const noteOnCalls = (ms: number): string =>
  `Each of these calls waits at least ${ms} ms until PostgreSQL's write-ahead log (WAL) is safe, with every tool. The CPU time shows what the tools themselves cost.`;

/** Where the time of a request that writes is divided into its parts. `rest` is what these parts don't explain. */
export const noteOnRest = (ms: number, rest: string): string =>
  `${rest} includes about ${ms} ms in which PostgreSQL makes its write-ahead log (WAL) safe. PostgreSQL doesn't count that as time of a statement.`;
