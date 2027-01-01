import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type pg from 'pg';
import { root } from '../builds.ts';
import { containerOfPostgres, inspectPostgres, startPostgres } from '../container.ts';
import { connect, connectWhenReady } from '../database.ts';
import { type Network, networkOf } from './network.ts';
import type { Run } from './results.ts';

const sql = (file: string) => readFileSync(join(root, 'shop', file), 'utf8');

export interface FreshDatabase {
  readonly url: string;
  readonly database: pg.Client;
  readonly size: Size;
}

/** How much the shop holds. The numbers per customer and per product are averages (see shop/seed.sql). */
export interface Size {
  readonly name: 'young' | 'grown';
  readonly customers: number;
  readonly ordersPerCustomer: number;
  readonly products: number;
  readonly reviewsPerProduct: number;
  /** Customers with 1,000 orders each, whom no request of the traffic asks for. */
  readonly longHistories: number;
  /** Products of one more category, which no request asks for either. They have the lowest ids. */
  readonly largeCategory: number;
  /** Carts that customers are filling, each with a session of its own. At least one for each customer. */
  readonly openCarts: number;
  /** What a run uses up: carts to check out, and orders to pack. */
  readonly cartsToCheckOut: number;
  readonly openOrders: number;
}

export const YOUNG = {
  name: 'young',
  ...{ customers: 5_000, ordersPerCustomer: 10, products: 1_000, reviewsPerProduct: 10 },
  ...{ longHistories: 0, largeCategory: 0 },
} as const;
export const GROWN = {
  name: 'grown',
  ...{ customers: 10_000, ordersPerCustomer: 50, products: 5_000, reviewsPerProduct: 50 },
  ...{ longHistories: 50, largeCategory: 2000 },
} as const;

/** The number of orders, which is also the id of the latest one. */
export const ordersIn = ({ customers, ordersPerCustomer, longHistories }: Size) =>
  customers * ordersPerCustomer + longHistories * 1000;

/** For the whole of seed.sql, which is sent as one query. The limit that `connect` sets for a statement stays. */
const SEED_TIMEOUT_MS = 10 * 60_000;

/** Calls `use` with a fresh copy of the shop, so that every client finds the same rows and the same next ids. */
export type WithFreshDatabase = <T>(use: (fresh: FreshDatabase) => Promise<T>) => Promise<T>;

/** Starts PostgreSQL, so that it can count statements (see queries.ts), and fills the shop. */
export const prepareDatabase = (size: Size): Promise<WithFreshDatabase> =>
  fill(
    startPostgres({
      command: ['postgres', '-c', 'shared_preload_libraries=pg_stat_statements'],
    }),
    size,
  );

/** How PostgreSQL runs while it is measured. The results name these settings. */
export const POSTGRES_SETTINGS = {
  shared_buffers: '1GB',
  max_wal_size: '2GB',
  checkpoint_timeout: '1h',
  // It would run at another moment for each tool. steps.ts vacuums before each step instead.
  autovacuum: 'off',
  // Notes the time of each statement, but only in the step that asks for it (see steps.ts).
  shared_preload_libraries: 'pg_stat_statements',
  'pg_stat_statements.track_planning': 'on',
};

const postgresWithSettings = [
  'postgres',
  ...Object.entries(POSTGRES_SETTINGS).flatMap((each) => ['-c', each.join('=')]),
];

/** Shops of several sizes in one PostgreSQL. */
export interface FilledShops<Name extends string = Size['name']> {
  readonly shops: Record<Name, WithFreshDatabase>;
  /** Such as `PostgreSQL 18.7`. */
  readonly version: string;
  readonly container: Run['databaseContainer'];
}

export interface MeasuredDatabase<Name extends string = Size['name']> extends FilledShops<Name> {
  readonly network: Network;
  readonly pid: number;
}

/**
 * With the settings of a measurement, but at the published port and on any core, so that it also works where no
 * time can be measured, such as with Docker on a Mac.
 */
export const prepareShops = <Name extends string>(
  sizes: Record<Name, Size>,
): Promise<FilledShops<Name>> => fillAll(startPostgres({ command: postgresWithSettings }), sizes);

/** Like `prepareDatabase`, but for measuring: with the files in memory, on the given cores, and on a network that can be delayed. */
export async function prepareMeasuredDatabase<Name extends string>(
  sizes: Record<Name, Size>,
  cores: number[],
): Promise<MeasuredDatabase<Name>> {
  const url = new URL(
    startPostgres({
      runOptions: ['--tmpfs', '/var/lib/postgresql:rw,size=4g', '--entrypoint', 'taskset'],
      command: ['--cpu-list', cores.join(), 'docker-entrypoint.sh', ...postgresWithSettings],
    }),
  );
  const pid = Number(inspectPostgres('{{.State.Pid}}'));
  const network = networkOf(pid);
  if (network.address !== undefined) url.host = network.address;
  return { ...(await fillAll(url.href, sizes)), network, pid };
}

async function fillAll<Name extends string>(
  url: string,
  sizes: Record<Name, Size>,
): Promise<FilledShops<Name>> {
  const { rows } = await (await connectWhenReady(url)).query('show server_version');
  const version = `PostgreSQL ${rows[0].server_version.split(' ')[0]}`;
  const shops: Record<string, WithFreshDatabase> = {};
  for (const [name, size] of Object.entries<Size>(sizes)) {
    shops[name] = await fill(url, size, name);
  }
  return { shops, version, container: containerOfPostgres() };
}

/** `name` tells the shops in one PostgreSQL apart. */
async function fill(url: string, size: Size, name = 'shop'): Promise<WithFreshDatabase> {
  const admin = await connectWhenReady(url);
  const urlOf = (database: string) => Object.assign(new URL(url), { pathname: database }).href;

  await admin.query(`create database seeded_${name}`);
  const seeded = await connect(urlOf(`seeded_${name}`));
  await seeded.query(sql('schema.sql'));
  const settings = {
    ...{ customers: size.customers, orders_each: size.ordersPerCustomer, products: size.products },
    ...{ reviews_each: size.reviewsPerProduct, long_histories: size.longHistories },
    large_category: size.largeCategory,
    ...{ carts: size.cartsToCheckOut, open_carts: size.openCarts, open_orders: size.openOrders },
  };
  for (const [setting, value] of Object.entries(settings)) {
    await seeded.query(`set shop.${setting} = ${value}`);
  }
  const seed = { text: sql('seed.sql'), query_timeout: SEED_TIMEOUT_MS };
  await seeded.query(seed);
  await seeded.query('vacuum analyze');
  await seeded.end();

  return async (use) => {
    await admin.query(`drop database if exists ${name} with (force)`);
    await admin.query(`create database ${name} template seeded_${name}`);
    const database = await connect(urlOf(name));
    try {
      return await use({ url: urlOf(name), database, size });
    } finally {
      await database.end();
    }
  };
}
