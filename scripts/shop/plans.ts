import { GROWN, YOUNG } from './database.ts';
import { FULL_WARM_UP_SECONDS } from './results.ts';

// The young shop has only a short warm-up and 10 requests per second, so it needs few carts and open orders.
const YOUNG_SIZE = { ...YOUNG, openCarts: 50_000, cartsToCheckOut: 10_000, openOrders: 10_000 };

/** Seconds for each step, and the sizes of the shops. */
export const PLANS = {
  full: {
    ...{ warmUpSeconds: FULL_WARM_UP_SECONDS, youngWarmUpSeconds: 10, aloneWarmUpSeconds: 5 },
    ...{ maximumSeconds: 12, trafficSeconds: 60, aloneSeconds: 30 },
    ...{
      caseWarmUpSeconds: 5,
      shareOfWarmUpRequests: 1,
      caseAnswers: 50,
      manyCaseAnswers: 250,
      paymentSeconds: 30,
      singleWarmUpSeconds: 120,
      singleSeconds: 5,
    },
    ...{ memoryLittleSeconds: 600, memorySteadySeconds: 3600, memoryEverySeconds: 10 },
    coldStarts: 20,
    // Calculated from a short run, a full one uses up at most about 102,000 carts, with `pg` on Bun, and 118,000 open
    // orders, with Prisma 7 on Bun. In each step that sends as many as possible, up to 4,800 of them are for requests
    // that the load generator has read ahead and never sends.
    sizes: {
      grown: { ...GROWN, openCarts: 200_000, cartsToCheckOut: 150_000, openOrders: 150_000 },
      young: YOUNG_SIZE,
    },
  },
  short: {
    ...{ warmUpSeconds: 5, youngWarmUpSeconds: 2, aloneWarmUpSeconds: 2 },
    ...{ maximumSeconds: 1, trafficSeconds: 2, aloneSeconds: 1.5 },
    ...{
      caseWarmUpSeconds: 0.5,
      shareOfWarmUpRequests: 0.1,
      caseAnswers: 5,
      manyCaseAnswers: 5,
      paymentSeconds: 3,
      singleWarmUpSeconds: 3,
      singleSeconds: 0.25,
    },
    ...{ memoryLittleSeconds: 3, memorySteadySeconds: 20, memoryEverySeconds: 2 },
    coldStarts: 3,
    // A short run uses up about 20,000 carts and 27,000 open orders, most of them for requests that were read ahead.
    sizes: {
      grown: { ...GROWN, openCarts: 50_000, cartsToCheckOut: 50_000, openOrders: 50_000 },
      young: YOUNG_SIZE,
    },
  },
};
