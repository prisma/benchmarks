import type pg from 'pg';
import { type Answers, differences, whereTheyDiffer } from '../check.ts';
import type { Reply, Shop } from './clients.ts';

/** The smallest shop in which every request below finds what it asks for. */
export const CUSTOMERS = 5_000;

const sessionOf = (customer: number) => `session-${String(customer).padStart(24, '0')}`;

/**
 * Carts of all sizes, 1 to 5 items. A cart and the one 500 later have the same products, because the
 * shop has 500, so their checkouts compete for the stock. Customers and carts have the same ids.
 */
const CARTS = [0, 500].flatMap((from) => Array.from({ length: 20 }, (_, i) => from + i + 1));
const CART_SENT_TWICE = 24;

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
      (select json_agg(i order by "cartId", "productId") from "CartItem" i where "cartId" <= 30) carts,
      (select json_build_object(
        'Customer', (select count(*) from "Customer"), 'Session', (select count(*) from "Session"),
        'Product', (select count(*) from "Product"), 'Cart', (select count(*) from "Cart"),
        'CartItem', (select count(*) from "CartItem"), 'Order', (select count(*) from "Order"),
        'OrderItem', (select count(*) from "OrderItem"))) counts`,
    [CUSTOMERS * 10],
  );
  const { orders, ...rest } = rows[0];
  for (const order of orders) order.placedAt = new Date(order.placedAt).toISOString();
  return { orders, ...rest };
}

/** A client's answers to every request, and the rows that it stored. */
export async function answersOf(shop: Shop, database: pg.Client): Promise<Answers> {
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
  answers['a cart of somebody else'] = await ask(409, 'POST', checkOut(25), sessionOf(26));

  const { orders, ...rest } = await storedRows(database);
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
  return answers;
}

/** What differs from the expected answers, in words, or nothing. */
export function problemsOf(expected: Answers, actual: Answers): string[] {
  return differences(expected, actual).map((name) => {
    const [wanted, got] = whereTheyDiffer(expected[name], actual[name]);
    return `${name}\n    expected: ${wanted}\n    answered: ${got}`;
  });
}
