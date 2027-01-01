import { GROWN, YOUNG } from './database.ts';
import { FULL_WARM_UP_SECONDS } from './results.ts';

// The young shop has only a short warm-up and 10 requests per second, so it needs few carts and open orders.
const YOUNG_SIZE = { ...YOUNG, openCarts: 50_000, cartsToCheckOut: 10_000, openOrders: 10_000 };

/** Seconds for each step, and the sizes of the shops. */
export const PLANS = {
  full: {
    ...{ warmUpSeconds: FULL_WARM_UP_SECONDS, youngWarmUpSeconds: 10, otherWayWarmUpSeconds: 5 },
    ...{ maximumSeconds: 12, trafficSeconds: 60, aloneSeconds: 30 },
    // Calculated from a short run, a full one uses up at most about 66,000 carts, with `pg`, and 87,000 open orders,
    // with Prisma 7 on Bun.
    sizes: {
      grown: { ...GROWN, openCarts: 200_000, cartsToCheckOut: 150_000, openOrders: 150_000 },
      young: YOUNG_SIZE,
    },
  },
  short: {
    ...{ warmUpSeconds: 5, youngWarmUpSeconds: 2, otherWayWarmUpSeconds: 2 },
    ...{ maximumSeconds: 1, trafficSeconds: 2, aloneSeconds: 1.5 },
    sizes: {
      grown: { ...GROWN, openCarts: 50_000, cartsToCheckOut: 25_000, openOrders: 25_000 },
      young: YOUNG_SIZE,
    },
  },
};
