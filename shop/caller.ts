import { createInterface } from 'node:readline';
import {
  type Calls,
  type MoreCalls,
  type NewProduct,
  type PriceLine,
  priceListOf,
  productsOf,
} from './server.ts';

/** Calls that are only measured by themselves. No page of the shop makes them. */
export interface SingleCalls {
  customer(id: number): PromiseLike<object | null>;
  /** Some customers after an id. */
  customers(after: number, limit: number): PromiseLike<object[]>;
  /** The latest order of each of the 50 customers after an id. Who has none is left out. */
  latestOrderOfEach(after: number): PromiseLike<object[]>;
  /** These four return the product. */
  createProduct(product: NewProduct): PromiseLike<object>;
  changePrice(id: number, priceCents: number): PromiseLike<object | null>;
  /** Changes the name and the price of the product with this SKU, or adds it. */
  storePriceLine(line: PriceLine): PromiseLike<object>;
  deleteProduct(sku: string): PromiseLike<object | null>;
}

type AllCalls = Calls & MoreCalls & SingleCalls;
type Method = Exclude<keyof AllCalls, 'otherWays' | 'allOrdersOnPage'>;

/** What the calls need to know of the shop. */
export interface ShopOfCalls {
  readonly customers: number;
  /** The ids of the products begin at 1. */
  readonly products: number;
}

interface Kind {
  readonly method: Method;
  /** What the call gets at its nth turn. The same for every tool. */
  args(n: number, shop: ShopOfCalls): readonly unknown[];
  /** How many records it returns at least, or says that it has stored. With fewer, the call has failed. */
  readonly least: number;
}
const kind = <M extends Method>(
  method: M,
  args: (n: number, shop: ShopOfCalls) => Parameters<AllCalls[M]>,
  least = 1,
): Kind => ({ method, args, least });

/** From 1 to `most`, far apart for two numbers that follow each other. */
const spread = (n: number, most: number) => 1 + ((n * 7919) % most);
/** After which id a list has so many customers. */
const startOf = (n: number, count: number, { customers }: ShopOfCalls) =>
  spread(n, customers - count + 1) - 1;
/** So that its products have other names than those that are created one by one. */
const FIRST_BATCH_OF_100 = 1_000_000_000;

/** The names of the products that are there to be deleted. */
export const skuToDelete = (n: number) => `DELETE-${n}`;

/** The kinds of calls that are measured without a web server. */
export const KINDS = {
  'read 1 customer': kind('customer', (n, { customers }) => [spread(n, customers)]),
  'read 50 customers': kind('customers', (n, shop) => [startOf(n, 50, shop), 50], 50),
  'read 5,000 customers': kind('customers', (n, shop) => [startOf(n, 5000, shop), 5000], 5000),
  'read 50 customers with their latest 3 orders': kind(
    'customerList',
    (n, shop) => [startOf(n, 50, shop), 50],
    50,
  ),
  'create 1 product': kind('createProduct', (n) => productsOf(n, 1) as [NewProduct]),
  'update 1 product': kind('changePrice', (n, { products }) => [spread(n, products), 100 + n]),
  // In turn a new product, and one that the shop has.
  'upsert 1 product': kind('storePriceLine', (n) => [priceListOf(n, 2)[n % 2] as PriceLine]),
  'delete 1 product': kind('deleteProduct', (n) => [skuToDelete(n)]),
  'create 100 products': kind('addProducts', (n) => [productsOf(FIRST_BATCH_OF_100 + n, 100)], 100),
  'add up the orders of 50 customers': kind(
    'customersWithSpending',
    (n, shop) => [startOf(n, 50, shop)],
    50,
  ),
  'read the latest order of each of 50 customers': kind('latestOrderOfEach', (n, shop) => [
    startOf(n, 50, shop),
  ]),
  'take the next open order': kind('takeOrderToPack', () => []),
} satisfies Record<string, Kind>;
export type KindName = keyof typeof KINDS;

/** What the process is asked to do, each as a line of JSON. */
export type Command =
  /** One call, for its answer. */
  | { readonly call: KindName; readonly n: number }
  /** Calls of these kinds in turn, for some seconds, with `atOnce` always under way. */
  | {
      readonly kinds: readonly {
        readonly name: KindName;
        /** The number of its first call. */
        readonly from: number;
        /** After so many calls, it is left out. */
        readonly most: number;
      }[];
      readonly atOnce: number;
      readonly seconds: number;
    };

export interface Called {
  /** Such as `customers(77, 50)`. */
  readonly call: string;
  readonly answer: unknown;
}
/** In ms, and the durations in µs. */
export interface Timed {
  /** Of each call that succeeded. */
  readonly durations: number[];
  readonly failed: number;
  readonly firstFailure: string;
  /** From the first call to the last answer. */
  readonly passedMs: number;
  /** Of the whole process, garbage collection included. */
  readonly cpuMs: number;
}
/** A reply, as a line of JSON. */
export type Reply<T> = { readonly result: T } | { readonly error: string };

const sizeOf = (answer: unknown) =>
  typeof answer === 'number' ? answer : Array.isArray(answer) ? answer.length : answer ? 1 : 0;

function callOf(calls: AllCalls, { method, args, least }: Kind, shop: ShopOfCalls) {
  const call = calls[method] as (...args: readonly unknown[]) => PromiseLike<unknown>;
  return async (n: number) => {
    const answer = await call(...args(n, shop));
    if (sizeOf(answer) < least)
      throw new Error(`${method} returned ${sizeOf(answer)} records, and not ${least}`);
    return answer;
  };
}

const textOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function measure(
  calls: AllCalls,
  shop: ShopOfCalls,
  { kinds, atOnce, seconds }: Extract<Command, { kinds: unknown }>,
): Promise<Timed> {
  const all = kinds.map(({ name, from, most }) => ({
    call: callOf(calls, KINDS[name], shop),
    ...{ next: from, end: from + most },
  }));
  let turn = 0;
  const nextKind = () => {
    for (let i = 0; i < all.length; i++) {
      const found = all[turn++ % all.length];
      if (found && found.next < found.end) return found;
    }
    return undefined;
  };
  const durations: number[] = [];
  let failed = 0;
  let firstFailure = '';
  const cpu = process.cpuUsage();
  const start = performance.now();
  const end = start + seconds * 1000;
  let last = start;
  const callAgainAndAgain = async () => {
    while (last < end) {
      const one = nextKind();
      if (one === undefined) return;
      const from = performance.now();
      try {
        await one.call(one.next++);
        last = performance.now();
        durations.push(Math.round((last - from) * 1000));
      } catch (error) {
        last = performance.now();
        if (failed++ === 0) firstFailure = textOf(error);
      }
    }
  };
  await Promise.all(Array.from({ length: atOnce }, callAgainAndAgain));
  const { user, system } = process.cpuUsage(cpu);
  return {
    ...{ durations, failed, firstFailure },
    ...{ passedMs: last - start, cpuMs: (user + system) / 1000 },
  };
}

/** With the number of the call instead of whole products. nights/reader.ts has to know the form. */
export function shownCall(name: KindName, n: number, shop: ShopOfCalls): string {
  const args = KINDS[name].args(n, shop);
  const shown = args.some((each) => typeof each === 'object') ? [n] : args;
  return `${KINDS[name].method}(${shown.join(', ')})`;
}

async function obey(calls: AllCalls, shop: ShopOfCalls, command: Command): Promise<Called | Timed> {
  if ('kinds' in command) return measure(calls, shop, command);
  const { call, n } = command;
  return { call: shownCall(call, n, shop), answer: await callOf(calls, KINDS[call], shop)(n) };
}

/**
 * Makes the calls of `KINDS` in the shop at SHOP_DATABASE_URL, without a web server. Each line on stdin is a `Command`, and
 * the answer to it a line on stdout. SHOP_OF_CALLS has the `ShopOfCalls`. Ends with its stdin.
 */
export async function serveCalls(open: (databaseUrl: string) => AllCalls): Promise<void> {
  const { SHOP_DATABASE_URL: databaseUrl = '', SHOP_OF_CALLS: shop = '' } = process.env;
  const calls = open(databaseUrl);
  for await (const line of createInterface({ input: process.stdin })) {
    const reply: Reply<Called | Timed> = await obey(calls, JSON.parse(shop), JSON.parse(line)).then(
      (result) => ({ result }),
      (error: unknown) => ({ error: textOf(error) }),
    );
    process.stdout.write(`${JSON.stringify(reply)}\n`);
  }
  process.exit();
}
