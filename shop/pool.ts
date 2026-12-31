import pg from 'pg';

/** The connections that all tools hold: each uses the pool of `pg`, and none shows it to the app. */
const pools = new Set<pg.Pool>();

const connect = pg.Pool.prototype.connect as (this: pg.Pool, ...args: unknown[]) => unknown;
pg.Pool.prototype.connect = function (this: pg.Pool, ...args: unknown[]) {
  pools.add(this);
  return connect.apply(this, args);
} as typeof pg.Pool.prototype.connect;

/** How many connections are in use now, and how many calls wait for one. */
export function poolState(): { inUse: number; waiting: number } | null {
  const [pool, another] = pools;
  if (pool === undefined || another !== undefined) return null;
  return { inUse: pool.totalCount - pool.idleCount, waiting: pool.waitingCount };
}
