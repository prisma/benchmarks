import { setTimeout } from 'node:timers/promises';
import type pg from 'pg';
import { type Answers, differences, whereTheyDiffer } from '../check.ts';
import { connect } from '../database.ts';
import type { Reply, ShopServer } from './clients.ts';
import type { FreshDatabase } from './database.ts';
import { tokenOf } from './traffic.ts';

/** The smallest shop in which every request below finds what it asks for. */
export const CUSTOMER_COUNT = 5_000;

/**
 * Carts of all sizes, 1 to 5 items. In the smallest shop, carts 1 and 501 hold the same products, because
 * the seed picks them by the cart's id and there are 500. So their checkouts compete for the stock. Cart n
 * belongs to customer n.
 */
const CARTS = [0, 500].flatMap((from) => Array.from({ length: 20 }, (_, i) => from + i + 1));
const CART_SENT_TWICE = 24;
const CART_OF_ANOTHER_CUSTOMER = 25;
/** The customer changes these two while they are checked out. */
const CART_WITH_ADDED_PRODUCT = 28;
const CART_WITH_CHANGED_QUANTITY = 29;

interface StoredOrder {
  readonly id: number;
  readonly customerId: number;
  readonly placedAt: string;
  readonly items: unknown[];
}

/**
 * Removes the id and time of a new order, because they differ in every run. If the time isn't about
 * now, or the answer isn't the order that the database has, it keeps them, so that the comparison
 * finds a difference.
 */
export function withoutNewValues(order: StoredOrder, answer: unknown = order): unknown {
  const { items: _, ...row } = order;
  const isNow = Math.abs(Date.now() - Date.parse(order.placedAt)) < 60_000;
  const isStored = answer === order || differences({ row }, { row: answer }).length === 0;
  if (!isNow || !isStored) return answer;
  const { id: _id, placedAt: _placedAt, ...rest } = answer as StoredOrder;
  return rest;
}

/**
 * What checkouts change: the new orders with their items, the stock left of each product sold, what is
 * left in the carts, and the number of rows in every table.
 */
async function storedRows(
  database: pg.Client,
  customers: number,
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
    [customers * 10, [...CARTS, CART_SENT_TWICE, CART_OF_ANOTHER_CUSTOMER]],
  );
  const { orders, ...rest } = rows[0];
  for (const order of orders) order.placedAt = new Date(order.placedAt).toISOString();
  return { orders, ...rest };
}

/**
 * Changes a cart while its checkout runs, and returns what the customer then has: the lines that were
 * ordered, and those still in the cart. A lock on the cart's products holds the checkout up. In `pg`,
 * it has deleted the lines by then, so a change of one waits for it, and then finds no row. In Prisma,
 * it deletes them last, so the change succeeds at once.
 */
async function changeDuringCheckout(
  shop: ShopServer,
  { url, database, customers }: FreshDatabase,
  cart: number,
  sql: string,
  statuses: number[],
) {
  const customer = await connect(url);
  let isChanged = false;
  /** Returns when so many wait for a lock, or when the cart is changed. */
  const waiting = async (count: number) => {
    const deadline = Date.now() + 10_000;
    for (;;) {
      const { rows } = await database.query('select from pg_locks where not granted');
      if (rows.length >= count || isChanged) return;
      if (Date.now() > deadline)
        throw new Error(
          `Cart ${cart} could not be changed during its checkout, because nothing waited for the locked products within 10 seconds`,
        );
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
    const checkout = shop.ask('POST', `/checkout/${cart}`, tokenOf(cart));
    await waiting(1);
    const change = customer.query(sql, [cart]);
    const noteChange = () => {
      isChanged = true;
    };
    change.then(noteChange, noteChange);
    await waiting(2);
    await database.query('commit');
    const { status } = await checkout;
    const { rowCount } = await change;
    if (!statuses.includes(status)) {
      throw new Error(
        `POST /checkout/${cart}, while the cart changed, was answered with ${status} instead of ${statuses.join(' or ')}`,
      );
    }
    const { rows: lines } = await database.query(
      `select "productId", quantity from "CartItem" where "cartId" = $1 union all
       select "productId", quantity from "OrderItem" i join "Order" o on o.id = i."orderId"
       where o."customerId" = $1 and o.id > $2 order by "productId"`,
      [cart, customers * 10],
    );
    return { changed: rowCount === 1, lines };
  } finally {
    await customer.end();
  }
}

/** A client's answers to every request, and the rows that it stored. */
export async function answersOf(shop: ShopServer, fresh: FreshDatabase): Promise<Answers> {
  const answers: Answers = {};
  /** Throws on another status, because wrong ones that all clients agree on would go unnoticed. */
  const ask = async (expected: number, ...[method, path, token]: Parameters<ShopServer['ask']>) => {
    const { status, body } = await shop.ask(method, path, token);
    if (status !== expected) {
      throw new Error(
        `${method} ${path} was answered with ${status} instead of ${expected}: ${JSON.stringify(body)}`,
      );
    }
    return body;
  };
  const read = async (expected: number, path: string, token?: string) => {
    const name = `GET ${path}${token === undefined ? '' : ` with the session token ${token}`}`;
    answers[name] = await ask(expected, 'GET', path, token);
  };
  await Promise.all([
    ...[1, 5, 50, 499].map((id) => read(200, `/products/${id}`)),
    read(404, '/products/999999'),
    ...[0, 77, 2500, fresh.customers - 20, fresh.customers].map((after) =>
      read(200, `/customers?after=${after}`, tokenOf(1)),
    ),
    read(401, '/customers?after=0'),
    read(401, '/customers?after=0', 'unknown'),
    read(401, '/customers?after=0', 'expired'),
  ]);

  const checkOut = (cart: number) => `/checkout/${cart}`;
  const placed = await Promise.all(
    CARTS.map((cart) => ask(201, 'POST', checkOut(cart), tokenOf(cart))),
  );
  const twice: Reply[] = await Promise.all(
    [1, 2].map(() => shop.ask('POST', checkOut(CART_SENT_TWICE), tokenOf(CART_SENT_TWICE))),
  );
  answers['two checkouts of one cart at once: their statuses'] = twice
    .map(({ status }) => status)
    .sort();
  answers['a cart that is empty'] = await ask(409, 'POST', checkOut(1), tokenOf(1));
  answers['a cart of somebody else'] = await ask(
    409,
    'POST',
    checkOut(CART_OF_ANOTHER_CUSTOMER),
    tokenOf(1),
  );

  const { orders, ...rest } = await storedRows(fresh.database, fresh.customers);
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

  // After `storedRows`, which may rightly differ from here on: when a quantity changes during a
  // checkout, one tool orders the old quantity, and another refuses the checkout.
  const added = await changeDuringCheckout(
    shop,
    fresh,
    CART_WITH_ADDED_PRODUCT,
    'insert into "CartItem" values ($1, 1, 9)',
    [201],
  );
  answers[
    'a product added to a cart during its checkout: all lines then in the order or the cart'
  ] = added.lines;
  const { changed, lines } = await changeDuringCheckout(
    shop,
    fresh,
    CART_WITH_CHANGED_QUANTITY,
    `update "CartItem" set quantity = 9 where "cartId" = $1
     and "productId" = (select min("productId") from "CartItem" where "cartId" = $1)`,
    [201, 409],
  );
  if (changed !== (lines[0]?.quantity === 9)) {
    throw new Error(
      `The customer set a quantity in cart ${CART_WITH_CHANGED_QUANTITY} to 9 during its checkout, and that was lost. The order and the cart now have ${JSON.stringify(lines)}`,
    );
  }
  return answers;
}

export function problemsOf(expected: Answers, actual: Answers): string[] {
  return differences(expected, actual).map((name) => {
    const [wanted, got] = whereTheyDiffer(expected[name], actual[name]);
    return `${name}\n    expected: ${wanted}\n    answered: ${got}`;
  });
}
