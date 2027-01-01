import pg from 'pg';

/** The pools of `pg` in this process. Every tool has one inside, but doesn't show it to the app, so `connect` tells. */
const pools = new Set<pg.Pool>();

const connect = pg.Pool.prototype.connect as (this: pg.Pool, ...args: unknown[]) => unknown;
pg.Pool.prototype.connect = function (this: pg.Pool, ...args: unknown[]) {
  pools.add(this);
  return connect.apply(this, args);
} as typeof pg.Pool.prototype.connect;

/** How many connections to a database are in use now, and how many calls wait for one. */
export function poolState(databaseUrl: string): { inUse: number; waiting: number } | null {
  const [pool, another] = [...pools].filter(
    ({ options }) => options.connectionString === databaseUrl,
  );
  if (pool === undefined || another !== undefined) return null;
  return { inUse: pool.totalCount - pool.idleCount, waiting: pool.waitingCount };
}
