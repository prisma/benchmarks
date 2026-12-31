import { createHash } from 'node:crypto';
import { ordersIn, type Size } from './database.ts';

/** The rows that requests may use. */
export interface Stock {
  readonly size: Size;
  /** A cart that hasn't been checked out. Throws when none is left. */
  nextCart(): number;
  /** Throws when no order is left to pack, so that this isn't taken for a failure of the tool. */
  packOrder(): void;
}

export interface PlannedRequest {
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly token?: string;
  /** The status of a right answer. */
  readonly status: number;
}

/** From 0 up to 1, as `Math.random`. */
export type Random = () => number;

export interface RequestKind {
  readonly name: string;
  /** Counts up when the request comes to mean something else, because results before and after can't be compared. */
  readonly version: number;
  /** Its part of the whole traffic in percent. With 0, it is only measured alone. */
  readonly share: number;
  /** The names of the answers in answers.ts that show whether a tool does this request right. */
  readonly answerNames: RegExp;
  next(stock: Stock, random: Random): PlannedRequest;
}

/** Session n belongs to customer n, or if there are more sessions than customers, they take turns. */
export const tokenOf = (session: number) => `session-${String(session).padStart(24, '0')}`;

/** As in shop/seed.sql. Orders that are still open have none. */
export const trackingNumberOf = (order: number) => `TRACK-${String(order).padStart(10, '0')}`;

/** What the seed puts on a line of the open cart of a session. All have the first line, and some have five. */
export const productOnLine = ({ carts, products }: Size, session: number, line: number) =>
  1 + (((carts + session) * 31 + line * 3) % products);

/** How often a customer adds a product that is already in the cart. A guess: we know no figures from shops. */
const SHARE_ADDED_AGAIN = 0.1;

const upTo = (most: number, random: Random) => 1 + Math.floor(random() * most);
const get = (path: string, token?: string) =>
  ({ method: 'GET', path, status: 200, ...(token !== undefined && { token }) }) as const;
const someSession = ({ size }: Stock, random: Random) => tokenOf(upTo(size.customers, random));
/** Where a list of 50 customers may begin, so that it is full. */
const someStart = ({ size }: Stock, random: Random) => upTo(size.customers - 50, random);

/** The requests that are measured, and their shares of the whole traffic. To add or change one, edit only this list. */
export const REQUESTS: readonly RequestKind[] = [
  {
    name: 'product page',
    version: 2,
    share: 50,
    answerNames: /^GET \/products/,
    next: ({ size }, random) => get(`/products/${upTo(size.products, random)}`),
  },
  {
    name: 'category',
    version: 1,
    share: 30,
    answerNames: /^GET \/categories/,
    next: (_, random) => get(`/categories/${upTo(20, random)}?page=${upTo(3, random)}`),
  },
  {
    name: 'add to cart',
    version: 1,
    share: 6,
    answerNames: /^POST \/cart|^stored lines of carts/,
    next: ({ size }, random) => {
      const session = upTo(size.openCarts, random);
      // Always as many as the share says, however many requests a tool has answered before.
      const product =
        random() < SHARE_ADDED_AGAIN
          ? productOnLine(size, session, 1)
          : upTo(size.products, random);
      return {
        method: 'POST',
        path: `/cart/${product}`,
        token: tokenOf(session),
        status: 200,
      };
    },
  },
  {
    name: 'my orders',
    version: 1,
    share: 6,
    answerNames: /^GET \/orders/,
    next: (stock, random) => get('/orders', someSession(stock, random)),
  },
  {
    name: 'checkout',
    version: 2,
    share: 2,
    answerNames: /checkout|^a cart|^stored (orders|stock|carts|counts)$/,
    next: (stock) => {
      const cart = stock.nextCart();
      const customer = 1 + ((cart - 1) % stock.size.customers);
      return { method: 'POST', path: `/checkout/${cart}`, token: tokenOf(customer), status: 201 };
    },
  },
  {
    name: 'customers with their latest orders',
    version: 2,
    share: 2,
    answerNames: /^GET \/customers/,
    next: (stock, random) =>
      get(`/customers?after=${someStart(stock, random)}`, someSession(stock, random)),
  },
  {
    name: 'customers with what they spent',
    version: 1,
    share: 2,
    answerNames: /^GET \/spending/,
    next: (stock, random) =>
      get(`/spending?after=${someStart(stock, random)}`, someSession(stock, random)),
  },
  {
    name: 'next order to pack',
    version: 1,
    share: 2,
    answerNames: /^POST \/packing|^stored packing/,
    next: (stock, random) => {
      stock.packOrder();
      return { method: 'POST', path: '/packing', token: someSession(stock, random), status: 200 };
    },
  },
  {
    name: 'all orders',
    version: 1,
    share: 0,
    answerNames: /^GET \/all-orders/,
    next: (stock, random) => {
      const before = ordersIn(stock.size) + 1 - 20 * upTo(50, random);
      return get(`/all-orders?before=${before}`, someSession(stock, random));
    },
  },
  {
    name: 'order by tracking number',
    version: 1,
    share: 0,
    answerNames: /^GET \/tracking/,
    next: (stock, random) => {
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

export interface DueRequest {
  /** In µs from the start. */
  readonly due: number;
  /** Its number in the list of requests. */
  readonly kind: number;
  readonly request: PlannedRequest;
}

/** Random requests by their shares: those that are due in the given seconds, or without end if some are always under way. */
export function* trafficOf(
  requests: readonly RequestKind[],
  load: Load,
  seconds: number,
  stock: Stock,
  random: Random,
): Generator<DueRequest> {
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
    const { next } = requests[kind] as RequestKind;
    yield { due: Math.round(due), kind, request: next(stock, random) };
  }
}
