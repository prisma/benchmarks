import type pg from 'pg';
import type { ShopServer } from './clients.ts';
import type { FreshDatabase } from './database.ts';
import { type PlannedRequest, productInOpenCart, REQUESTS, randomOf, tokenOf } from './traffic.ts';

async function countStatements(database: pg.Client, shop: ShopServer, request: PlannedRequest) {
  const { method, path, token, status } = request;
  await database.query('select pg_stat_statements_reset()');
  const reply = await shop.ask(method, path, token);
  if (reply.status !== status) {
    throw new Error(
      `${method} ${path} answered with ${reply.status} instead of ${status} while its statements were counted: ${JSON.stringify(reply.body)}`,
    );
  }
  const { rows } = await database.query(
    `select sum(calls)::int calls from pg_stat_statements
     where dbid = (select oid from pg_database where datname = current_database())
     and query not like '%pg_stat_statements%'`,
  );
  return rows[0].calls as number;
}

/**
 * How many statements PostgreSQL gets for each request, `BEGIN` and `COMMIT` included, and the one that looks
 * up the session. The server must have answered requests before, because a new one also asks other things.
 */
export async function statementCountsOf(
  shop: ShopServer,
  { database, size }: FreshDatabase,
): Promise<Record<string, number>> {
  await database.query('create extension if not exists pg_stat_statements');
  const counts: Record<string, number> = {};
  const post = (path: string, customer: number, status: number): PlannedRequest => {
    return { method: 'POST', path, token: tokenOf(customer), status };
  };
  // Customers whom the check of the answers leaves alone. Carts 31 to 35 have 1 to 5 items.
  const add = (customer: number, line: number) =>
    post(`/cart/${productInOpenCart(size, customer, line)}`, customer, 200);
  const checkOut = (customer: number) => post(`/checkout/${customer}`, customer, 201);
  const several: Record<string, Record<string, PlannedRequest>> = {
    'add to cart': { 'not yet in it': add(31, 5), 'already in it': add(31, 1) },
    checkout: { '1 item': checkOut(31), '3 items': checkOut(33), '5 items': checkOut(35) },
  };
  const stock = { size, nextCart: () => 1, useOpenOrder() {} };
  for (const { name, next } of REQUESTS) {
    const planned = next(stock, randomOf(name));
    const cases = several[name] ?? {
      '': { ...planned, path: shop.pathsAlone?.[name] ?? planned.path },
    };
    for (const [which, each] of Object.entries(cases)) {
      counts[which ? `${name}, ${which}` : name] = await countStatements(database, shop, each);
    }
  }
  return counts;
}
