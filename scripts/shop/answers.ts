import { setTimeout } from 'node:timers/promises';
import type pg from 'pg';
import { type Answers, differences, whereTheyDiffer } from '../check.ts';
import { connect } from '../database.ts';
import type { Reply, Shop } from './clients.ts';
import type { Copy } from './database.ts';

/** The smallest shop in which every request below finds what it asks for. */
export const CUSTOMERS = 5_000;

const sessionOf = (customer: number) => `session-${String(customer).padStart(24, '0')}`;

/**
 * Carts of all sizes, 1 to 5 items. A cart and the one 500 later have the same products, because the
 * shop has 500, so their checkouts compete for the stock. Customers and carts have the same ids.
 */
const CARTS = [0, 500].flatMap((from) => Array.from({ length: 20 }, (_, i) => from + i + 1));
const CART_SENT_TWICE = 24;
const CART_OF_ANOTHER = 25;
/** Of 3 and 4 items. The customer changes them while they are checked out. */
const CART_ADDED_TO = 28;
const CART_CHANGED = 29;

interface StoredOrder {
  readonly id: number;
  readonly customerId: number;
  readonly placedAt: string;
  readonly items: unknown[];
}

/**
 * A new order without its id and time, which differ in every run. They stay, and so differ from what
 * is expected, if the time isn't now, or if the answer isn't the order that the database has.
 */
export function withoutNewValues(order: StoredOrder, answer: unknown = order): unknown {
  const { items: _, ...row } = order;
  const isNow = Math.abs(Date.now() - Date.parse(order.placedAt)) < 60_000;
  const isStored = answer === order || differences({ row }, { row: answer }).length === 0;
  if (!isNow || !isStored) return answer;
  const { id: _id, placedAt: _placedAt, ...rest } = answer as StoredOrder;
  return rest;
}

/** What checkouts store: the new orders with their items, the products sold, and all numbers of rows. */
async function storedRows(
  database: pg.Client,
): Promise<{ orders: StoredOrder[]; [other: string]: unknown }> {
  const { rows } = await database.query(
    `select
      (select coalesce(json_agg(o order by "customerId"), '[]') from (
        select *, (
          select json_agg(json_build_array("productId", quantity, "priceCents") order by "productId")
          from "OrderItem" where "orderId" = "Order".id
        ) items from "Order" where id > $1) o) orders,
      (select json_object_agg(id, stock) from "Product" where stock <> 1000000) stock,
      (select json_agg(i order by "cartId", "productId") from "CartItem" i where "cartId" = any($2)) carts,
      (select json_build_object(
        'Customer', (select count(*) from "Customer"), 'Session', (select count(*) from "Session"),
        'Product', (select count(*) from "Product"), 'Cart', (select count(*) from "Cart"),
        'CartItem', (select count(*) from "CartItem"), 'Order', (select count(*) from "Order"),
        'OrderItem', (select count(*) from "OrderItem"))) counts`,
    [CUSTOMERS * 10, [...CARTS, CART_SENT_TWICE, CART_OF_ANOTHER]],
  );
  const { orders, ...rest } = rows[0];
  for (const order of orders) order.placedAt = new Date(order.placedAt).toISOString();
  return { orders, ...rest };
}

/**
 * Changes a cart while its checkout runs, and returns what the customer then has: the lines that were
 * ordered, and those still in the cart. A lock on the stock of the cart's products holds the checkout
 * up. The change may have to wait for the checkout, and then finds nothing to change.
 */
async function changeDuringCheckout(
  shop: Shop,
  { url, database }: Copy,
  cart: number,
  sql: string,
) {
  const customer = await connect(url);
  const waiting = async (count: number) => {
    const deadline = Date.now() + 10_000;
    for (;;) {
      const { rows } = await database.query('select from pg_locks where not granted');
      if (rows.length >= count) return;
      if (Date.now() > deadline) throw new Error(`The checkout of cart ${cart} was not held up`);
      await setTimeout(10);
    }
  };
  try {
    await database.query('begin');
    await database.query(
      `select from "Product" where id in (select "productId" from "CartItem" where "cartId" = $1)
       for no key update`,
      [cart],
    );
    const checkout = shop.ask('POST', `/checkout/${cart}`, sessionOf(cart));
    await waiting(1);
    const change = customer.query(sql, [cart]);
    await Promise.race([change, waiting(2)]);
    await database.query('commit');
    const { status } = await checkout;
    const { rowCount } = await change;
    const { rows: lines } = await database.query(
      `select "productId", quantity from "CartItem" where "cartId" = $1 union all
       select "productId", quantity from "OrderItem" i join "Order" o on o.id = i."orderId"
       where o."customerId" = $1 and o.id > $2 order by "productId"`,
      [cart, CUSTOMERS * 10],
    );
    return { status, changed: rowCount === 1, lines };
  } finally {
    await customer.end();
  }
}

/** A client's answers to every request, and the rows that it stored. */
export async function answersOf(shop: Shop, copy: Copy): Promise<Answers> {
  const answers: Answers = {};
  /** Throws on another status, because wrong ones that all clients agree on would go unnoticed. */
  const ask = async (expected: number, ...[method, path, token]: Parameters<Shop['ask']>) => {
    const { status, body } = await shop.ask(method, path, token);
    if (status !== expected) {
      throw new Error(
        `${method} ${path} was answered with ${status} instead of ${expected}: ${JSON.stringify(body)}`,
      );
    }
    return body;
  };
  const read = async (expected: number, path: string, token?: string) => {
    const name = `GET ${path}${token === undefined ? '' : ` with ${token}`}`;
    answers[name] = await ask(expected, 'GET', path, token);
  };
  await Promise.all([
    ...[1, 5, 50, 499].map((id) => read(200, `/products/${id}`)),
    read(404, '/products/999999'),
    ...[0, 77, 2500, CUSTOMERS - 20, CUSTOMERS].map((after) =>
      read(200, `/customers?after=${after}`, sessionOf(1)),
    ),
    read(401, '/customers?after=0'),
    read(401, '/customers?after=0', 'unknown'),
    read(401, '/customers?after=0', 'expired'),
  ]);

  const checkOut = (cart: number) => `/checkout/${cart}`;
  const placed = await Promise.all(
    CARTS.map((cart) => ask(201, 'POST', checkOut(cart), sessionOf(cart))),
  );
  const twice: Reply[] = await Promise.all(
    [1, 2].map(() => shop.ask('POST', checkOut(CART_SENT_TWICE), sessionOf(CART_SENT_TWICE))),
  );
  answers['a cart sent twice at once'] = twice.map(({ status }) => status).sort();
  answers['a cart that is empty'] = await ask(409, 'POST', checkOut(1), sessionOf(1));
  answers['a cart of somebody else'] = await ask(
    409,
    'POST',
    checkOut(CART_OF_ANOTHER),
    sessionOf(1),
  );

  const { orders, ...rest } = await storedRows(copy.database);
  for (const [i, cart] of CARTS.entries()) {
    const stored = orders.find(({ customerId }) => customerId === cart);
    answers[`POST ${checkOut(cart)}`] = stored
      ? withoutNewValues(stored, placed[i])
      : 'stored no order';
  }
  answers['stored orders'] = orders.map((order) => ({
    order: withoutNewValues(order),
    items: order.items,
  }));
  for (const [name, rows] of Object.entries(rest)) answers[`stored ${name}`] = rows;

  // Last, because the tools may answer these differently, as long as the customer loses nothing.
  const added = await changeDuringCheckout(
    shop,
    copy,
    CART_ADDED_TO,
    'insert into "CartItem" values ($1, 1, 9)',
  );
  answers['the lines of a cart that gets another one during its checkout'] = added.lines;
  const { status, changed, lines } = await changeDuringCheckout(
    shop,
    copy,
    CART_CHANGED,
    `update "CartItem" set quantity = 9 where "cartId" = $1
     and "productId" = (select min("productId") from "CartItem" where "cartId" = $1)`,
  );
  answers['a quantity that changes during a checkout is kept, or cannot be changed any more'] =
    [201, 409].includes(status) && changed === (lines[0]?.quantity === 9);
  return answers;
}

/** What differs from the expected answers, in words, or nothing. */
export function problemsOf(expected: Answers, actual: Answers): string[] {
  return differences(expected, actual).map((name) => {
    const [wanted, got] = whereTheyDiffer(expected[name], actual[name]);
    return `${name}\n    expected: ${wanted}\n    answered: ${got}`;
  });
}
