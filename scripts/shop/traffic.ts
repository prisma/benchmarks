import { createHash } from 'node:crypto';

/** The rows that requests may use. */
export interface Stock {
  readonly customers: number;
  /** A cart that hasn't been checked out. Throws when none is left. */
  nextCart(): number;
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
  /** Its part of the whole traffic, in relation to the parts of the others. */
  readonly share: number;
  /** The names of the answers in answers.ts that show whether a tool does this request right. */
  readonly answerNames: RegExp;
  next(stock: Stock, random: Random): PlannedRequest;
}

export const tokenOf = (customer: number) => `session-${String(customer).padStart(24, '0')}`;

const upTo = (most: number, random: Random) => 1 + Math.floor(random() * most);

/** The requests that are measured, and their shares of the whole traffic. To add or change one, edit only this list. */
export const REQUESTS: readonly RequestKind[] = [
  {
    name: 'product page',
    version: 1,
    share: 25,
    answerNames: /^GET \/products/,
    next: ({ customers }, random) => ({
      method: 'GET',
      // The seed makes a tenth as many products as customers.
      path: `/products/${upTo(customers / 10, random)}`,
      status: 200,
    }),
  },
  {
    name: 'customer list',
    version: 1,
    share: 10,
    answerNames: /^GET \/customers/,
    next: ({ customers }, random) => ({
      method: 'GET',
      path: `/customers?after=${upTo(customers - 50, random)}`,
      token: tokenOf(upTo(customers, random)),
      status: 200,
    }),
  },
  {
    name: 'checkout',
    version: 1,
    share: 5,
    answerNames: /checkout|cart|^stored/,
    next: (stock) => {
      const cart = stock.nextCart();
      const customer = 1 + ((cart - 1) % stock.customers);
      return { method: 'POST', path: `/checkout/${cart}`, token: tokenOf(customer), status: 201 };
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
