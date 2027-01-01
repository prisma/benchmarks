import { GROWN, YOUNG } from './database.ts';
import { FULL_WARM_UP_SECONDS } from './results.ts';

// The young shop has only a short warm-up and 10 requests per second, so it needs few carts and open orders.
const YOUNG_SIZE = { ...YOUNG, openCarts: 50_000, cartsToCheckOut: 10_000, openOrders: 10_000 };

/** Seconds for each step, and the sizes of the shops. */
export const PLANS = {
  full: {
    ...{ warmUpSeconds: FULL_WARM_UP_SECONDS, youngWarmUpSeconds: 10, otherWayWarmUpSeconds: 5 },
    ...{ maximumSeconds: 12, trafficSeconds: 60, aloneSeconds: 30 },
    // `pg` would use up about 52,000 carts and 68,000 open orders in a full run, calculated from a short one.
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
