import { createHash } from 'node:crypto';
import { ordersIn, type Size } from './database.ts';

/** What one run of a client has to draw from. */
export interface Stock {
  readonly size: Size;
  /** A cart that hasn't been checked out. Throws when none is left. */
  nextCart(): number;
  /** Throws when no order is left to pack, so that this isn't taken for a failure of the tool. */
  packOrder(): void;
}

export interface Question {
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly token?: string;
  /** The status of a right answer. */
  readonly status: number;
}

/** From 0 up to 1, as `Math.random`. */
export type Random = () => number;

export interface ShopRequest {
  readonly name: string;
  /** Counts up when the request comes to mean something else, because results before and after can't be compared. */
  readonly version: number;
  /** Its part of the whole traffic in percent. With 0, it is only measured alone. */
  readonly share: number;
  /** The names of the answers in answers.ts that show whether a tool does this request right. */
  readonly answers: RegExp;
  question(stock: Stock, random: Random): Question;
}

export const tokenOf = (customer: number) => `session-${String(customer).padStart(24, '0')}`;

/** As in shop/seed.sql. Orders that are still open have none. */
export const trackingNumberOf = (order: number) => `TRACK-${String(order).padStart(10, '0')}`;

/**
 * One of five products that a customer's own cart has already, or may have: the seed puts the first ones into
 * it. So the carts don't grow without end, and not more with a tool that answers more requests.
 */
export const productToAdd = ({ carts, products }: Size, customer: number, line: number) =>
  1 + (((carts + customer) * 31 + line * 3) % products);

const upTo = (most: number, random: Random) => 1 + Math.floor(random() * most);
const get = (path: string, token?: string) =>
  ({ method: 'GET', path, status: 200, ...(token !== undefined && { token }) }) as const;
const someSession = ({ size }: Stock, random: Random) => tokenOf(upTo(size.customers, random));
/** Where a list of 50 customers may begin, so that it is full. */
const someStart = ({ size }: Stock, random: Random) => upTo(size.customers - 50, random);

/** The requests that are measured, and their shares of the whole traffic. Nothing else depends on which they are. */
export const REQUESTS: readonly ShopRequest[] = [
  {
    name: 'product page',
    version: 2,
    share: 50,
    answers: /^GET \/products/,
    question: ({ size }, random) => get(`/products/${upTo(size.products, random)}`),
  },
  {
    name: 'category',
    version: 1,
    share: 30,
    answers: /^GET \/categories/,
    question: (_, random) => get(`/categories/${upTo(20, random)}?page=${upTo(3, random)}`),
  },
  {
    name: 'add to cart',
    version: 1,
    share: 6,
    answers: /^POST \/cart|^stored lines of carts/,
    question: ({ size }, random) => {
      const customer = upTo(size.customers, random);
      return {
        method: 'POST',
        path: `/cart/${productToAdd(size, customer, upTo(5, random))}`,
        token: tokenOf(customer),
        status: 200,
      };
    },
  },
  {
    name: 'my orders',
    version: 1,
    share: 6,
    answers: /^GET \/orders/,
    question: (stock, random) => get('/orders', someSession(stock, random)),
  },
  {
    name: 'checkout',
    version: 2,
    share: 2,
    answers: /checkout|^a cart|^stored (orders|stock|carts|counts)$/,
    question: (stock) => {
      const cart = stock.nextCart();
      const customer = 1 + ((cart - 1) % stock.size.customers);
      return { method: 'POST', path: `/checkout/${cart}`, token: tokenOf(customer), status: 201 };
    },
  },
  {
    name: 'customers with their latest orders',
    version: 2,
    share: 2,
    answers: /^GET \/customers/,
    question: (stock, random) =>
      get(`/customers?after=${someStart(stock, random)}`, someSession(stock, random)),
  },
  {
    name: 'customers with what they spent',
    version: 1,
    share: 2,
    answers: /^GET \/spending/,
    question: (stock, random) =>
      get(`/spending?after=${someStart(stock, random)}`, someSession(stock, random)),
  },
  {
    name: 'next order to pack',
    version: 1,
    share: 2,
    answers: /^POST \/packing|^stored packing/,
    question: (stock, random) => {
      stock.packOrder();
      return { method: 'POST', path: '/packing', token: someSession(stock, random), status: 200 };
    },
  },
  {
    name: 'all orders',
    version: 1,
    share: 0,
    answers: /^GET \/all-orders/,
    question: (stock, random) => {
      const before = ordersIn(stock.size) + 1 - 20 * upTo(50, random);
      return get(`/all-orders?before=${before}`, someSession(stock, random));
    },
  },
  {
    name: 'order by tracking number',
    version: 1,
    share: 0,
    answers: /^GET \/tracking/,
    question: (stock, random) => {
      const sent = ordersIn(stock.size) - stock.size.openOrders;
      return get(`/tracking/${trackingNumberOf(upTo(sent, random))}`, someSession(stock, random));
    },
  },
];

/** The same numbers for the same seed, so that every client gets the same requests at the same moments. */
export function randomOf(seed: string): Random {
  let state = createHash('sha256').update(seed).digest().readUInt32LE();
  // Mulberry32
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export type Load =
  /** Requests arrive at random moments, this many per second on average. */
  | { readonly perSecond: number }
  /** So many are always under way. */
  | { readonly atOnce: number };

export interface Due {
  /** In µs from the start. */
  readonly due: number;
  /** Its number in the list of requests. */
  readonly kind: number;
  readonly question: Question;
}

/** Random requests by their shares: those that are due in the given seconds, or without end if some are always under way. */
export function* trafficOf(
  requests: readonly ShopRequest[],
  load: Load,
  seconds: number,
  stock: Stock,
  random: Random,
): Generator<Due> {
  const total = requests.reduce((sum, { share }) => sum + share, 0);
  let due = 0;
  for (;;) {
    if ('perSecond' in load) {
      // Arrivals that don't depend on each other have exponentially distributed gaps.
      due += (-Math.log(1 - random()) / load.perSecond) * 1e6;
      if (due >= seconds * 1e6) return;
    }
    let position = random() * total;
    const found = requests.findIndex(({ share }) => {
      position -= share;
      return position < 0;
    });
    // Rounding may leave the last position unfound.
    const kind = found < 0 ? requests.length - 1 : found;
    const request = requests[kind] as ShopRequest;
    yield { due: Math.round(due), kind, question: request.question(stock, random) };
  }
}
