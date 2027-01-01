import { setTimeout } from 'node:timers/promises';
import type pg from 'pg';
import { type Answers, differences, whereTheyDiffer } from '../check.ts';
import { connect } from '../database.ts';
import { type SlowQuestion, slowQuestionsOf } from './cases.ts';
import { type Client, REQUEST_TIMEOUT_SECONDS, type ShopServer, ToolFailed } from './clients.ts';
import { type FreshDatabase, ordersIn, type Size, YOUNG } from './database.ts';
import { pathInWay, productInOpenCart, REQUESTS, tokenOf, trackingNumberOf } from './traffic.ts';

/** The smallest shop in which every request below finds what it asks for. */
export const CHECK_SIZE: Size = {
  ...YOUNG,
  ...{ openCarts: YOUNG.customers, cartsToCheckOut: YOUNG.customers, openOrders: 1000 },
  // Otherwise, the slow queries that ask for these would get an empty answer, which is the same in a wrong way, too.
  ...{ longHistories: 5, largeCategory: 100 },
};

/**
 * Carts of all sizes, 1 to 5 items. In the smallest shop, carts 1 and 1001 hold the same products, because
 * the seed picks them by the cart's id and there are 1,000. So their checkouts compete for the stock. Cart n
 * belongs to customer n.
 */
const CARTS = [0, 1000].flatMap((from) => Array.from({ length: 20 }, (_, i) => from + i + 1));
const CART_SENT_TWICE = 24;
const CART_OF_ANOTHER_CUSTOMER = 25;
/** The customer changes these two while they are checked out. */
export const CART_WITH_ADDED_PRODUCT = 28;
const CART_WITH_CHANGED_QUANTITY = 29;

/** Customers who add products to their open carts, which have 1 to 5 lines. */
const CUSTOMERS_ADDING = [1, 2, 3, 4, 5];
/** Adds the same product 10 times at once. */
const CUSTOMER_ADDING_AT_ONCE = 6;
/** Adds a product while the cart is emptied. */
const CUSTOMER_ADDING_WHILE_EMPTIED = 7;
/** Add a product while their open cart is checked out. */
const CUSTOMER_ADDING_ONE_MORE_WHILE_BOUGHT = 31;
const CUSTOMER_ADDING_A_NEW_ONE_WHILE_BOUGHT = 32;
const PACKED_AT_ONCE = 20;

/** Stands where the answer would, so that one bad answer doesn't hide the others. */
export interface Unexpected {
  readonly unexpected: true;
  readonly reason: Problem['reason'];
  readonly details: string;
}

const isUnexpected = (value: unknown): value is Unexpected =>
  typeof value === 'object' && value !== null && 'unexpected' in value;

type Ask = (
  statuses: number[],
  ...question: Parameters<ShopServer['ask']>
) => Promise<{ status?: number; body: unknown }>;

/** Asks a server, and notes it when another status comes than those expected, or no answer. */
export const askerOf =
  (shop: Pick<ShopServer, 'ask'>): Ask =>
  async (statuses, ...question) => {
    try {
      const { status, body } = await shop.ask(...question);
      if (statuses.includes(status)) return { status, body };
      const details = `status ${status} instead of ${statuses.join(' or ')}: ${JSON.stringify(body)}`;
      return { body: { unexpected: true, reason: 'wrong answers', details } satisfies Unexpected };
    } catch (error) {
      if (!(error instanceof ToolFailed)) throw error;
      return {
        body: {
          unexpected: true,
          reason: 'the tool failed',
          details: error.message,
        } satisfies Unexpected,
      };
    }
  };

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
  lastOrder: number,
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
    [lastOrder, [...CARTS, CART_SENT_TWICE, CART_OF_ANOTHER_CUSTOMER]],
  );
  const { orders, ...rest } = rows[0];
  for (const order of orders) order.placedAt = new Date(order.placedAt).toISOString();
  return { orders, ...rest };
}

/**
 * Waits until a lock blocks `count` queries. Also returns when `isOver` says that a request ended without being
 * blocked, because then there will never be so many.
 */
async function waitUntilBlocked(
  database: pg.Client,
  count: number,
  isOver: () => boolean,
  what: string,
) {
  // Longer than the server has to answer, so that a server that hangs isn't taken for an error of ours.
  const deadline = Date.now() + REQUEST_TIMEOUT_SECONDS * 1500;
  for (;;) {
    const { rows } = await database.query('select from pg_locks where not granted');
    if (rows.length >= count || isOver()) return;
    if (Date.now() > deadline)
      throw new Error(
        `The check could not test ${what}. It locked rows so that this would have to wait for them, but nothing waited, and it didn't end either.`,
      );
    await setTimeout(10);
  }
}

/**
 * Changes a cart while its checkout runs, and returns what the customer then has: the lines that were
 * ordered, and those still in the cart. A lock on the cart's products holds the checkout up. In `pg`,
 * it has deleted the lines by then, so a change of one waits for it, and then finds no row. In Prisma,
 * it deletes them last, so the change succeeds at once.
 */
async function changeDuringCheckout<T>(
  ask: Ask,
  { database, size }: FreshDatabase,
  { cart, customer }: { readonly cart: number; readonly customer: number },
  change: () => Promise<T>,
  statuses: number[],
): Promise<{ changed: T; lines: { productId: number; quantity: number }[] } | Unexpected> {
  let isOver = false;
  const noteEnd = () => {
    isOver = true;
  };
  const waiting = (count: number) =>
    waitUntilBlocked(
      database,
      count,
      () => isOver,
      `a change of cart ${cart} during POST /checkout/${cart}`,
    );
  await database.query('begin');
  await database.query(
    `select from "Product" where id in (select "productId" from "CartItem" where "cartId" = $1)
     for no key update`,
    [cart],
  );
  const checkout = ask(statuses, 'POST', `/checkout/${cart}`, tokenOf(customer));
  checkout.then(noteEnd, noteEnd);
  await waiting(1);
  const changing = change();
  changing.then(noteEnd, noteEnd);
  await waiting(2);
  await database.query('commit');
  const { body } = await checkout;
  const changed = await changing;
  if (isUnexpected(body)) return body;
  const { rows: lines } = await database.query(
    `select "productId", quantity from "CartItem" where "cartId" = $1 union all
     select "productId", quantity from "OrderItem" i join "Order" o on o.id = i."orderId"
     where o."customerId" = $2 and o.id > $3 order by "productId"`,
    [cart, customer, ordersIn(size)],
  );
  return { changed, lines };
}

/**
 * A tool adds a product while it checks out the same cart. One tool orders the old quantity, and another refuses the
 * checkout. So what counts is what the customer has of each product in the order and the cart together.
 */
async function answerToAddingWhileBought(
  ask: Ask,
  fresh: FreshDatabase,
  customer: number,
  line: number,
) {
  const { rows } = await fresh.database.query('select "cartId" from "Session" where token = $1', [
    tokenOf(customer),
  ]);
  const product = productInOpenCart(fresh.size, customer, line);
  const found = await changeDuringCheckout(
    ask,
    fresh,
    { cart: rows[0].cartId, customer },
    async () => (await ask([200], 'POST', `/cart/${product}`, tokenOf(customer))).body,
    [201, 409],
  );
  if (isUnexpected(found)) return found;
  if (isUnexpected(found.changed)) return found.changed;
  const quantities: Record<number, number> = {};
  for (const { productId, quantity } of found.lines)
    quantities[productId] = (quantities[productId] ?? 0) + quantity;
  return quantities;
}

/** Adds products to carts that have them and to others that don't, some at the same time. */
async function answersToAdding(ask: Ask, fresh: FreshDatabase): Promise<Answers> {
  const { database, size } = fresh;
  const answers: Answers = {};
  const add = async (customer: number, product: number, status = 200) =>
    (await ask([status], 'POST', `/cart/${product}`, tokenOf(customer))).body;
  for (const customer of CUSTOMERS_ADDING) {
    for (const line of [1, 5]) {
      const product = productInOpenCart(size, customer, line);
      answers[`POST /cart/${product} for customer ${customer}`] = await add(customer, product);
    }
  }
  answers['POST /cart/999999, which does not exist'] = await add(1, 999_999, 404);
  // Which of them sees which quantity is chance.
  const product = productInOpenCart(size, CUSTOMER_ADDING_AT_ONCE, 5);
  const atOnce = await Promise.all(
    Array.from({ length: 10 }, () => add(CUSTOMER_ADDING_AT_ONCE, product)),
  );
  answers[`POST /cart/${product} ten times at once`] = atOnce.find(isUnexpected) ?? 'all answered';
  answers['POST /cart while the cart is emptied'] = await answerToAddingWhileEmptied(ask, fresh);
  const { rows } = await database.query(
    `select
      (select json_agg(i order by "cartId", "productId") from "CartItem" i
       where "cartId" = any(select "cartId" from "Session" where token = any($1))) carts,
      (select count(*) from "CartItem") lines, (select sum(quantity) from "CartItem") quantity`,
    [[...CUSTOMERS_ADDING, CUSTOMER_ADDING_AT_ONCE, CUSTOMER_ADDING_WHILE_EMPTIED].map(tokenOf)],
  );
  answers['stored lines of carts to which products were added, and how many there are in all'] =
    rows[0];
  return answers;
}

/**
 * Deletes the lines of a cart while one more of a product in it is being added. The lines are locked first, so
 * the tool's write waits. When it goes on, the line is gone, even if the tool had seen it before.
 */
async function answerToAddingWhileEmptied(ask: Ask, { database, size }: FreshDatabase) {
  const customer = CUSTOMER_ADDING_WHILE_EMPTIED;
  const lines = '"CartItem" where "cartId" = (select "cartId" from "Session" where token = $1)';
  let isOver = false;
  await database.query('begin');
  await database.query(`select from ${lines} for update`, [tokenOf(customer)]);
  const path = `/cart/${productInOpenCart(size, customer, 1)}`;
  const added = ask([200], 'POST', path, tokenOf(customer)).finally(() => {
    isOver = true;
  });
  await waitUntilBlocked(database, 1, () => isOver, `POST ${path} while the cart is emptied`);
  await database.query(`delete from ${lines}`, [tokenOf(customer)]);
  await database.query('commit');
  return (await added).body;
}

/** Takes the oldest open orders, first while a colleague is taking the oldest one, and then many at once. */
async function answersToPacking(ask: Ask, { database }: FreshDatabase): Promise<Answers> {
  const answers: Answers = {};
  const pack = async () => (await ask([200], 'POST', '/packing', tokenOf(1))).body;
  await database.query('begin');
  await database.query(`select from "Order" where status = 'open' order by id limit 1 for update`);
  answers['POST /packing while a colleague takes the oldest order'] = await pack().finally(() =>
    database.query('commit'),
  );
  const atOnce = await Promise.all(Array.from({ length: PACKED_AT_ONCE }, pack));
  answers['POST /packing many times at once: the orders'] =
    atOnce.find(isUnexpected) ??
    atOnce.sort((a, b) => (a as StoredOrder).id - (b as StoredOrder).id);
  const { rows } = await database.query(
    `select (select json_agg(o order by id) from "Order" o where status = 'packing') packing,
      (select json_object_agg(status, count order by status) from (
        select status, count(*) from "Order" group by status) by_status) counts`,
  );
  answers["the stored orders with the status 'packing', and how many have each status"] = rows[0];
  return answers;
}

/** The requests that a server can do in another way than in the whole traffic, and that way. */
function otherWaysOf({ way, requestsWithOptionOnlyAlone = [], otherWays = {} }: Client) {
  const ways = new Map([
    ...requestsWithOptionOnlyAlone.map((name) => [name, way] as const),
    ...Object.entries(otherWays),
  ]);
  for (const name of ways.keys()) {
    if (!REQUESTS.some((request) => request.name === name))
      throw new Error(`There is another way for "${name}", which is no request of traffic.ts`);
  }
  return ways;
}

/** For messages about the answers of `serverInOtherWays`. */
export const inOtherWaysText = (client: Client) =>
  `With ${[...otherWaysOf(client)].map(([name, { option }]) => `"${name}" in the way "${option}"`).join(', ')}:`;

/**
 * Lets a server do each request for which it has another way in that way. The answers have to be the same as in the
 * usual way. Returns nothing if the server has no other ways. Throws for a question that belongs to no request,
 * because it would be asked in the usual way without anybody noticing. For the young shop, give it `youngShopOf(shop)`.
 */
export function serverInOtherWays(shop: ShopServer): ShopServer | undefined {
  const others = otherWaysOf(shop.client);
  if (others.size === 0) return undefined;
  return {
    ...shop,
    ask(method, path, token) {
      const request = REQUESTS.find(({ answerNames }) => answerNames.test(`${method} ${path}`));
      if (request === undefined) throw new Error(`"${method} ${path}" belongs to no request`);
      const other = others.get(request.name);
      return shop.ask(method, other ? pathInWay(path, other) : path, token);
    },
  };
}

/** A client's answers to every request, and the rows that it stored. */
export async function answersOf(shop: ShopServer, fresh: FreshDatabase): Promise<Answers> {
  const answers: Answers = {};
  const ask = askerOf(shop);
  const read = async (expected: number, path: string, token?: string) => {
    const name = `GET ${path}${token === undefined ? '' : ` with the session token ${token}`}`;
    answers[name] = (await ask([expected], 'GET', path, token)).body;
  };
  const { size } = fresh;
  const lastOrder = ordersIn(size);
  const lastSent = lastOrder - size.openOrders;
  await Promise.all([
    ...[1, 5, 50, 499].map((n) => read(200, `/products/${size.largeCategory + n}`)),
    read(404, '/products/999999'),
    // The last page of a category is full, and the next one empty.
    ...['1?page=1', '1?page=2', '7?page=3', '20?page=5', '20?page=6', '999?page=1'].map((page) =>
      read(200, `/categories/${page}`),
    ),
    // In the smallest shop, they have 0, 5 and 35 orders.
    ...[1, 5, 10].map((customer) => read(200, '/orders', tokenOf(customer))),
    ...['/customers', '/spending'].flatMap((list) =>
      [0, 77, 2500, size.customers - 20, size.customers].map((after) =>
        read(200, `${list}?after=${after}`, tokenOf(1)),
      ),
    ),
    read(200, '/all-orders', tokenOf(1)),
    ...[lastSent, 11, 1].map((before) => read(200, `/all-orders?before=${before}`, tokenOf(1))),
    ...[1, lastSent].map((order) => read(200, `/tracking/${trackingNumberOf(order)}`, tokenOf(1))),
    read(404, '/tracking/unknown', tokenOf(1)),
    ...['/orders', '/customers?after=0', '/spending?after=0', '/all-orders', '/tracking/1'].map(
      (path) => read(401, path),
    ),
    read(401, '/orders', 'unknown'),
    read(401, '/orders', 'expired'),
  ]);
  Object.assign(answers, await answersToAdding(ask, fresh), await answersToPacking(ask, fresh));

  const checkOut = (cart: number) => `/checkout/${cart}`;
  const placed = await Promise.all(
    CARTS.map((cart) => ask([201], 'POST', checkOut(cart), tokenOf(cart))),
  );
  const twice = await Promise.all(
    [1, 2].map(() => ask([201, 409], 'POST', checkOut(CART_SENT_TWICE), tokenOf(CART_SENT_TWICE))),
  );
  answers['two checkouts of one cart at once: their statuses'] =
    twice.map(({ body }) => body).find(isUnexpected) ?? twice.map(({ status }) => status).sort();
  answers['a cart that is empty'] = (await ask([409], 'POST', checkOut(1), tokenOf(1))).body;
  answers['a cart of somebody else'] = (
    await ask([409], 'POST', checkOut(CART_OF_ANOTHER_CUSTOMER), tokenOf(1))
  ).body;

  const { orders, ...rest } = await storedRows(fresh.database, lastOrder);
  for (const [i, cart] of CARTS.entries()) {
    const stored = orders.find(({ customerId }) => customerId === cart);
    const answer = placed[i]?.body;
    answers[`POST ${checkOut(cart)}`] = isUnexpected(answer)
      ? answer
      : stored
        ? withoutNewValues(stored, answer)
        : 'stored no order';
  }
  answers['stored orders'] = orders.map((order) => ({
    order: withoutNewValues(order),
    items: order.items,
  }));
  for (const [name, rows] of Object.entries(rest)) answers[`stored ${name}`] = rows;

  // After `storedRows`, which may rightly differ from here on: when a quantity changes during a
  // checkout, one tool orders the old quantity, and another refuses the checkout.
  const changeInSql = async (cart: number, sql: string, statuses: number[]) => {
    const customer = await connect(fresh.url);
    try {
      const change = async () => (await customer.query(sql, [cart])).rowCount === 1;
      return await changeDuringCheckout(ask, fresh, { cart, customer: cart }, change, statuses);
    } finally {
      // Otherwise, the end of this copy of the shop would cut the connection, and that ends the whole run.
      await customer.end();
    }
  };
  const added = await changeInSql(
    CART_WITH_ADDED_PRODUCT,
    'insert into "CartItem" values ($1, 1, 9)',
    [201],
  );
  answers[
    'a product added to a cart during its checkout: all lines then in the order or the cart'
  ] = isUnexpected(added) ? added : added.lines;
  const changed = await changeInSql(
    CART_WITH_CHANGED_QUANTITY,
    `update "CartItem" set quantity = 9 where "cartId" = $1
     and "productId" = (select min("productId") from "CartItem" where "cartId" = $1)`,
    [201, 409],
  );
  const lost = (lines: { quantity: number }[]): Unexpected => ({
    unexpected: true,
    reason: 'wrong answers',
    details: `lost: the order and the cart have ${JSON.stringify(lines)}`,
  });
  answers['a quantity set to 9 in a cart during its checkout'] = isUnexpected(changed)
    ? changed
    : changed.changed === (changed.lines[0]?.quantity === 9)
      ? 'kept'
      : lost(changed.lines);
  answers[
    'POST /cart for a product in the cart while it is bought: what is then ordered or in it'
  ] = await answerToAddingWhileBought(ask, fresh, CUSTOMER_ADDING_ONE_MORE_WHILE_BOUGHT, 1);
  answers['POST /cart for a new product while the cart is bought: what is then ordered or in it'] =
    await answerToAddingWhileBought(ask, fresh, CUSTOMER_ADDING_A_NEW_ONE_WHILE_BOUGHT, 5);

  await fresh.database.query('begin');
  await fresh.database.query(`select from "Order" where status = 'open' for update`);
  answers['POST /packing while colleagues take all open orders'] = (
    await ask([404], 'POST', '/packing', tokenOf(1))
  ).body;
  await fresh.database.query('rollback');
  return answers;
}

interface Cart {
  readonly lines: { readonly productId: number; readonly quantity: number }[];
  readonly totalCents: number | null;
  /** Of all products, so that also a wrong one is noticed. */
  readonly stock: number;
}
const cartIn = async (database: pg.Client, cart: number): Promise<Cart> => {
  const { rows } = await database.query(
    `select
      coalesce(json_agg(json_build_object('productId', p.id, 'quantity', i.quantity) order by p.id)
        filter (where p.id is not null), '[]') lines,
      sum(i.quantity * p."priceCents")::int "totalCents",
      (select sum(stock)::float from "Product") stock
    from "CartItem" i join "Product" p on p.id = i."productId" where i."cartId" = $1`,
    [cart],
  );
  return rows[0];
};

/**
 * What a checkout with a payment has stored, compared with the cart as it was before. Each way has a cart of its own, so
 * the order itself can't be compared.
 */
async function storedByPayment(
  { database, size }: FreshDatabase,
  cart: number,
  before: Cart,
  answer: unknown,
) {
  const after = await cartIn(database, cart);
  const { rows } = await database.query(
    `select *, (
      select json_agg(json_build_object('productId', "productId", 'quantity', quantity) order by "productId")
      from "OrderItem" where "orderId" = o.id
    ) lines from "Order" o where id > $1 and "customerId" = $2 and status <> 'cancelled'`,
    [ordersIn(size), cart],
  );
  const pieces = before.lines.reduce((sum, { quantity }) => sum + quantity, 0);
  return rows.length === 0
    ? {
        orders: 0,
        stockTaken: before.stock - after.stock,
        keepsTheCart: differences({ lines: before.lines }, { lines: after.lines }).length === 0,
      }
    : rows.map(({ lines, ...order }) => ({
        status: order.status,
        hasLinesOfCart: differences({ lines: before.lines }, { lines }).length === 0,
        hasTotalOfCart: order.totalCents === before.totalCents,
        isTheAnswer:
          differences({ order: JSON.parse(JSON.stringify(order)) }, { order: answer }).length === 0,
        hasTakenTheStock: before.stock - after.stock === pieces,
        linesLeftInCart: after.lines.length,
      }));
}

/** The rows that a request with a batch of new rows has stored, without their ids, and without the number of the batch. */
async function storedByBatch({ database }: FreshDatabase, path: string, answer: unknown) {
  const batch = /batch=(\d+)/.exec(path)?.[1] ?? '';
  const isCustomer = path.startsWith('/customers');
  const { rows } = await (isCustomer
    ? database.query(
        `select c.*, (select json_agg(json_build_object(
            'placedAt', "placedAt", 'status', status, 'totalCents', "totalCents", 'trackingNumber', "trackingNumber",
            'items', (select json_agg(json_build_array("productId", quantity, "priceCents") order by "productId")
              from "OrderItem" where "orderId" = o.id)
          ) order by "placedAt") from "Order" o where "customerId" = c.id) orders
         from "Customer" c where email = $1`,
        [`imported${batch}@example.com`],
      )
    : database.query(
        `select sku, name, description, "priceCents", stock, attributes, "reviewCount" from "Product"
         where sku like $1 or name like $2 order by sku`,
        [`%-${batch}-%`, `% of price list ${batch}`],
      ));
  const withoutNew = ({ id: _, createdAt: __, ...row }: Record<string, unknown>) => row;
  const [customer] = rows;
  const isStored =
    !isCustomer ||
    (customer !== undefined &&
      (answer as { id?: unknown }).id === customer.id &&
      Math.abs(Date.now() - Date.parse(String(customer.createdAt))) < 60_000);
  const text = JSON.stringify({
    answer: isCustomer ? withoutNew(Object(answer)) : answer,
    ...(isCustomer && { isStored }),
    stored: rows.map(withoutNew),
  });
  return JSON.parse(text.replaceAll(new RegExp(`(?<!\\d)${batch}(?!\\d)`, 'g'), '…'));
}

/**
 * The answers to the questions about the slow queries, or, for the first client, what is right for them. With an answer
 * to a request that writes comes what it stored. Use a shop that nothing has changed.
 */
export async function slowAnswersOf(
  shop: ShopServer,
  fresh: FreshDatabase,
  chosen: 'asked' | 'rightAnswer',
): Promise<Answers> {
  const ask = askerOf(shop);
  const answers: Answers = {};
  const { database, size } = fresh;
  // One after the other, because some answers have several megabytes, and because each may store something.
  for (const question of slowQuestionsOf(shop.client, size)) {
    const { method, path, token, status } = question[chosen];
    const name = chosen === 'asked' ? question.name : question.nameOfRightAnswer;
    if (name in answers) continue;
    const cart = Number(/^\/paid-checkout\/(\d+)/.exec(path)?.[1]);
    const before = cart ? await cartIn(database, cart) : undefined;
    const { body } = await ask([status], method, path, token);
    if (method === 'GET' || isUnexpected(body)) answers[name] = body;
    else if (before) answers[name] = await storedByPayment(fresh, cart, before, body);
    else answers[name] = await storedByBatch(fresh, path, body);
  }
  return answers;
}

/** Each question about the slow queries that a server answered wrongly. */
export async function slowProblemsOf(
  shop: ShopServer,
  fresh: FreshDatabase,
  expected: Answers,
): Promise<(Problem & { readonly question: SlowQuestion })[]> {
  const questions = slowQuestionsOf(shop.client, fresh.size);
  const own = Object.fromEntries(
    questions.map(({ name, nameOfRightAnswer }) => [name, expected[nameOfRightAnswer]]),
  );
  return problemsOf(own, await slowAnswersOf(shop, fresh, 'asked')).flatMap((problem) => {
    const question = questions.find(({ name }) => name === problem.answerName);
    return question ? [{ ...problem, question }] : [];
  });
}

export interface Problem {
  /** Its name in `Answers`. */
  readonly answerName: string;
  readonly reason: 'wrong answers' | 'the tool failed';
  readonly details: string;
}

export function problemsOf(expected: Answers, actual: Answers): Problem[] {
  return differences(expected, actual).map((answerName) => {
    const answer = actual[answerName];
    const [wanted, got] = isUnexpected(answer)
      ? [whereTheyDiffer(expected[answerName], undefined)[0], answer.details]
      : whereTheyDiffer(expected[answerName], answer);
    return {
      answerName,
      reason: isUnexpected(answer) ? answer.reason : 'wrong answers',
      details: `${answerName}\n    expected: ${wanted}\n    answered: ${got}`,
    };
  });
}

/** Throws if the answers with which all others are compared can't be right, because nothing else would notice. */
export function requireNoneUnexpected(answers: Answers): Answers {
  for (const [answerName, answer] of Object.entries(answers)) {
    if (isUnexpected(answer))
      throw new Error(
        `The first client answered wrongly, and all others are compared with it. ${answerName}: ${answer.details}`,
      );
  }
  return answers;
}
