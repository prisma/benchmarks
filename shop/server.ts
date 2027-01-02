import http from 'node:http';
import { pipeline } from 'node:stream/promises';
import { setTimeout } from 'node:timers/promises';
import { poolState } from './pool.ts';

const { SHOP_DATABASE_URL: databaseUrl = '', SHOP_YOUNG_DATABASE_URL: youngDatabaseUrl = '' } =
  process.env;

export const CATEGORY_PAGE_SIZE = 20;

/** Opens the database at an address, and returns the calls to it. */
export type OpenCalls = (databaseUrl: string) => OpenedCalls | Promise<OpenedCalls>;
/** Only the server with the main ways of a tool has the calls that are there for a pattern. */
type OpenedCalls = Calls & Partial<MoreCalls>;

/** What each tool has to do. The answers of all tools have the same fields. */
export interface Calls {
  /** A product with its pictures and the latest 5 reviews. */
  product(id: number): PromiseLike<object | null>;
  /** A page of a category's products, the newest first, each with its main picture, and how many there are. */
  productsInCategory(id: number, page: number): Promise<{ products: object[]; total: number }>;
  session(token: string): PromiseLike<Session | null>;
  /** Puts one more of a product into a cart, and returns what is in the cart, or null if there is no such product. */
  addToCart(cartId: number, productId: number): Promise<object[] | null>;
  /** The latest 10 orders of a customer with their items and products, and how many there are. */
  myOrders(customerId: number): Promise<{ orders: object[]; total: number }>;
  /** Turns a customer's cart into an order, and returns the order. Throws `CheckoutRefused`. */
  checkout(customerId: number, cartId: number): PromiseLike<object>;
  /** Some customers after an id, 50 if nothing else is asked for, each with the latest 3 orders. */
  customerList(after: number, limit: number): PromiseLike<object[]>;
  /** 50 customers after an id, each with how many orders they placed, and what they spent. */
  customersWithSpending(after: number): PromiseLike<object[]>;
  /** Marks the oldest open order that nobody else is taking as being packed, and returns it. */
  takeOrderToPack(): PromiseLike<object | null>;
  /** The latest orders, or those before an order, 20 if nothing else is asked for, each with its customer. */
  allOrders(before: number | undefined, limit: number): PromiseLike<object[]>;
  /** The same by the number of the page. Only other ways have it. */
  allOrdersOnPage?(page: number): PromiseLike<object[]>;
  orderWithTrackingNumber(trackingNumber: string): PromiseLike<object | null>;
  /** Other ways to do some of these tasks, with the same results. A request names the one that it wants. */
  readonly otherWays?: Readonly<Record<string, Partial<Calls & MoreCalls & Exports>>>;
}

/** Only for the memory that an export takes. Each of its ways is one of several, and none is the usual one. */
export interface Exports {
  /** The first order items by their id. Whether it holds all of them at once is what its ways differ in. */
  orderItems(count: number): AsyncIterable<OrderItem>;
}
interface OrderItem {
  readonly id: number;
  readonly orderId: number;
  readonly productId: number;
  readonly quantity: number;
  readonly priceCents: number;
}
export const EXPORT_PAGE_SIZE = 1000;

/** What each tool does only to show a pattern that makes an app slow. */
export interface MoreCalls {
  /** Returns how many it added. */
  addProducts(products: readonly NewProduct[]): PromiseLike<number>;
  /** Changes the names and prices of the products that are there, and adds the others. Returns how many are on the list. */
  loadPriceList(lines: readonly PriceLine[]): PromiseLike<number>;
  /** Stores a customer with all orders and their items, and returns the customer. */
  importCustomer(customer: NewCustomer): PromiseLike<object>;
  /** The number of orders on each day, in UTC, and their sum. */
  salesByDay(from: Date, until: Date): PromiseLike<DayOfSales[]>;
  /** The checkout, with a service that takes the payment. Throws `CheckoutRefused` and `PaymentRefused`. */
  checkoutWithPayment(customerId: number, cartId: number, pay: Pay): PromiseLike<object>;
}

export interface NewProduct {
  readonly sku: string;
  readonly name: string;
  readonly description: string;
  readonly priceCents: number;
  readonly stock: number;
  readonly attributes: { readonly colour: string };
}

export type PriceLine = Pick<NewProduct, 'sku' | 'name' | 'description' | 'priceCents'>;

export interface NewCustomer {
  readonly email: string;
  readonly name: string;
  readonly city: string;
  readonly country: string;
  readonly orders: readonly {
    readonly placedAt: Date;
    readonly status: string;
    readonly totalCents: number;
    readonly items: readonly {
      readonly productId: number;
      readonly quantity: number;
      readonly priceCents: number;
    }[];
  }[];
}

export interface DayOfSales {
  /** Such as `2026-12-30`. */
  readonly day: string;
  readonly count: number;
  /** SQL allows for a sum of nothing. */
  readonly salesCents: number | null;
}

/** Asks the payment service for an amount, and says whether it was paid. */
export type Pay = (totalCents: number) => Promise<boolean>;

export class PaymentRefused extends Error {}

/**
 * The items of each new order, with its id. Nothing promises that new orders come back in the order given. So each is
 * found by a value that only one order of this customer has: here, its time. An import often has a number for that.
 */
export function itemsOfNewOrders(
  created: readonly { id: number; placedAt: Date }[],
  orders: NewCustomer['orders'],
) {
  return created.flatMap(({ id, placedAt }) => {
    const order = orders.find((each) => each.placedAt.getTime() === placedAt.getTime());
    if (order === undefined)
      throw new Error(`The new order ${id} has the time of none that was given`);
    return order.items.map((item) => ({ ...item, orderId: id }));
  });
}

interface Session {
  customerId: number;
  cartId: number;
  expiresAt: Date;
}

/** The customer has no such cart, or it is empty, or it has changed since the checkout read it. */
export class CheckoutRefused extends Error {}

interface Line {
  productId: number;
  quantity: number;
  product: { priceCents: number };
}

export function newOrderOf(cart: readonly Line[]) {
  const items = cart.map(({ productId, quantity, product: { priceCents } }) => ({
    productId,
    quantity,
    priceCents,
  }));
  const totalCents = items.reduce((sum, item) => sum + item.quantity * item.priceCents, 0);
  return { totalCents, items };
}

const PAYMENT_MS = 300;
/** Stands for a service on the internet. */
const payWith =
  (card: string | null): Pay =>
  async () => {
    await setTimeout(PAYMENT_MS);
    return card !== 'refused';
  };

// A real app would get these rows with the request. Here they follow from two numbers in its URL, because the load
// generator sends no body. So every tool gets the same ones.
const numbersUpTo = (count: number) => Array.from({ length: count }, (_, i) => i + 1);
const skuOf = (product: number) => `SKU-${String(product).padStart(8, '0')}`;

export const productsOf = (batch: number, count: number): NewProduct[] =>
  numbersUpTo(count).map((n) => ({
    ...{ sku: `NEW-${batch}-${n}`, name: `New product ${n} of batch ${batch}` },
    description: `What a customer reads about this product. `.repeat(12),
    ...{ priceCents: 100 + n, stock: 1000, attributes: { colour: 'red' } },
  }));

/** The smallest shop has so many products, whose numbers begin at 1. */
const PRODUCTS_IN_EACH_SHOP = 1000;

/**
 * Every second line is a product that the shop has: with 100 lines, batch n has the 50 products from 50n + 1 on, and
 * begins again at 1 after the last one.
 */
export const priceListOf = (batch: number, count: number): PriceLine[] =>
  numbersUpTo(count).map((n) => ({
    sku:
      n % 2 === 0
        ? skuOf(1 + (((batch * count + n) / 2 - 1) % PRODUCTS_IN_EACH_SHOP))
        : `LIST-${batch}-${n}`,
    ...{ name: `Product ${n} of price list ${batch}`, description: 'From a supplier.' },
    priceCents: 200 + n,
  }));

const customerOf = (batch: number, orders: number): NewCustomer => ({
  ...{ email: `imported${batch}@example.com`, name: `Imported customer ${batch}` },
  ...{ city: 'City', country: 'Country' },
  orders: numbersUpTo(orders).map((n) => ({
    ...{ placedAt: new Date(Date.UTC(2020, 0, n)), status: 'delivered', totalCents: 2 * (100 + n) },
    items: [{ productId: n, quantity: 2, priceCents: 100 + n }],
  })),
});

const DAY_MS = 24 * 60 * 60 * 1000;

/** Adds up the orders of each day in the app, for the slow way of `salesByDay`. */
export function addUpByDay(
  orders: readonly { placedAt: Date; totalCents: number }[],
): DayOfSales[] {
  const days = new Map<string, { count: number; salesCents: number }>();
  for (const { placedAt, totalCents } of orders) {
    const day = placedAt.toISOString().slice(0, 10);
    const sales = days.get(day) ?? { count: 0, salesCents: 0 };
    sales.count++;
    sales.salesCents += totalCents;
    days.set(day, sales);
  }
  return [...days]
    .map(([day, sales]) => ({ day, ...sales }))
    .sort((a, b) => (a.day < b.day ? -1 : 1));
}

interface ShopRequest {
  readonly method: string | undefined;
  readonly url: string | undefined;
  readonly authorization: string | null | undefined;
}

async function sessionOf(calls: Calls, { authorization }: ShopRequest) {
  const token = authorization?.replace('Bearer ', '');
  const session = token ? await calls.session(token) : null;
  return session !== null && session.expiresAt > new Date() ? session : undefined;
}

/** The path below which the young shop is, if there is one beside the main shop. */
const YOUNG_PATH = '/young';

interface Shops {
  readonly main: OpenedCalls;
  /** Opens the young shop with the first request to it. */
  young(): OpenedCalls | Promise<OpenedCalls>;
}

/** An answer that is sent while it is made. */
class TextInParts {
  readonly parts: AsyncGenerator<string>;
  constructor(parts: AsyncGenerator<string>) {
    this.parts = parts;
  }
}

const PART_LENGTH = 16_384;
async function* linesOf(items: AsyncIterable<OrderItem>): AsyncGenerator<string> {
  let part = '';
  for await (const { id, orderId, productId, quantity, priceCents } of items) {
    part += `${id},${orderId},${productId},${quantity},${priceCents}\n`;
    if (part.length >= PART_LENGTH) {
      yield part;
      part = '';
    }
  }
  // Bun asks no more after an empty part, and the answer would never end.
  if (part !== '') yield part;
}

type Answer = readonly [status: number, body: unknown];

const foundOr404 = (body: object | null, ifNone: string): Answer =>
  body === null ? [404, ifNone] : [200, body];

async function route(shops: Shops, request: ShopRequest): Promise<Answer> {
  const { pathname, searchParams } = new URL(request.url ?? '/', 'http://localhost');
  const isYoung = pathname.startsWith(`${YOUNG_PATH}/`);
  const [, kind, id = ''] = (isYoung ? pathname.slice(YOUNG_PATH.length) : pathname).split('/');
  const way = searchParams.get('way');
  const numberOf = (name: string, usual = Number.NaN) => Number(searchParams.get(name) ?? usual);
  const page = `${request.method} ${kind}`;
  const usual = await (isYoung ? shops.young() : shops.main);
  const other = way === null ? usual : usual.otherWays?.[way];
  if (other === undefined) {
    const known = Object.keys(usual.otherWays ?? {}).join(', ') || 'none';
    return [404, `This server has no way named "${way}". It has: ${known}`];
  }
  // Without the usual calls, so that a way fails for a task that it doesn't have, and isn't taken for the usual one.
  const calls = { session: usual.session, ...other } as Calls & MoreCalls & Exports;

  if (page === 'GET products')
    return foundOr404(await calls.product(Number(id)), 'No such product');
  if (page === 'GET categories')
    return [200, await calls.productsInCategory(Number(id), numberOf('page'))];
  if (page === 'GET pool') return [200, poolState(isYoung ? youngDatabaseUrl : databaseUrl)];

  const session = await sessionOf(calls, request);
  if (session === undefined) return [401, 'Not logged in'];
  const { customerId, cartId } = session;
  const [batch, count] = [numberOf('batch'), numberOf('count')];

  switch (page) {
    case 'POST cart':
      return foundOr404(await calls.addToCart(cartId, Number(id)), 'No such product');
    case 'GET orders':
      return [200, await calls.myOrders(customerId)];
    case 'POST checkout':
      return [201, await calls.checkout(customerId, Number(id))];
    case 'GET customers':
      return [200, await calls.customerList(numberOf('after'), numberOf('limit', 50))];
    case 'GET spending':
      return [200, await calls.customersWithSpending(numberOf('after'))];
    case 'POST packing':
      return foundOr404(await calls.takeOrderToPack(), 'No open order is free to pack');
    case 'GET all-orders': {
      if (searchParams.has('page')) {
        if (!calls.allOrdersOnPage) return [404, 'The usual way has no page numbers'];
        return [200, await calls.allOrdersOnPage(numberOf('page'))];
      }
      const before = searchParams.has('before') ? numberOf('before') : undefined;
      return [200, await calls.allOrders(before, numberOf('limit', 20))];
    }
    case 'POST products':
      return [201, { count: await calls.addProducts(productsOf(batch, count)) }];
    case 'POST price-list':
      return [200, { count: await calls.loadPriceList(priceListOf(batch, count)) }];
    case 'POST customers':
      return [201, await calls.importCustomer(customerOf(batch, count))];
    case 'GET sales': {
      const until = new Date(searchParams.get('until') ?? Date.now());
      const from = new Date(until.getTime() - numberOf('days') * DAY_MS);
      return [200, await calls.salesByDay(from, until)];
    }
    case 'POST paid-checkout': {
      const pay = payWith(searchParams.get('card'));
      return [201, await calls.checkoutWithPayment(customerId, Number(id), pay)];
    }
    case 'GET tracking':
      return foundOr404(
        await calls.orderWithTrackingNumber(id),
        'No order has this tracking number',
      );
    case 'GET order-items':
      return [200, new TextInParts(linesOf(calls.orderItems(numberOf('count'))))];
    default:
      return [404, 'No such page'];
  }
}

async function answer(shops: Shops, request: ShopRequest): Promise<Answer> {
  try {
    return await route(shops, request);
  } catch (error) {
    if (error instanceof PaymentRefused) return [402, 'The payment was refused'];
    if (error instanceof CheckoutRefused) return [409, 'This cart is empty or has changed'];
    console.error(error);
    return [500, String(error)];
  }
}

const hostname = '127.0.0.1';

function serveOnNode(shops: Shops): void {
  const server = http.createServer(async ({ method, url, headers }, response) => {
    const { authorization } = headers;
    const [status, body] = await answer(shops, { method, url, authorization });
    if (body instanceof TextInParts) {
      response.writeHead(status, { 'content-type': 'text/csv' });
      // Waits while the connection is full. After an error, whoever asked gets no end of the answer.
      await pipeline(body.parts, response).catch(console.error);
      return;
    }
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  });
  server.listen(0, hostname, () => {
    const address = server.address();
    if (address !== null && typeof address === 'object') console.log(address.port);
  });
}

/** The part of Bun's API that this uses. Bun's own types would declare its globals for Node's code, too. */
interface Bun {
  serve(options: { port: number; hostname: string; fetch(request: Request): Promise<Response> }): {
    port: number;
  };
}

const streamOf = (parts: AsyncGenerator<string>) =>
  new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await parts.next();
        if (done) controller.close();
        else if (value !== '') controller.enqueue(new TextEncoder().encode(value));
      } catch (error) {
        console.error(error);
        controller.error(error);
      }
    },
  });

function serveOnBun(shops: Shops, bun: Bun): void {
  const { port } = bun.serve({
    port: 0,
    hostname,
    async fetch({ method, url, headers }) {
      const authorization = headers.get('authorization');
      const [status, body] = await answer(shops, { method, url, authorization });
      if (body instanceof TextInParts) return new Response(streamOf(body.parts), { status });
      return Response.json(body, { status });
    },
  });
  console.log(port);
}

/**
 * Serves the shop on a free port, which it prints, with the web server that each runtime has:
 *   GET /products/<id>, GET /categories/<id>?page=<from 1>,
 *   POST /cart/<product id>, GET /orders, POST /checkout/<cart id>,
 *   and for the staff GET /customers?after=<id>&limit=<number>, GET /spending?after=<id>, POST /packing,
 *   GET /all-orders?before=<id>&limit=<number> and GET /tracking/<tracking number>.
 * Only for the patterns that make an app slow (see `MoreCalls`), with rows that follow from the numbers:
 *   POST /products?count=<number>&batch=<number>, POST /price-list?count=<number>&batch=<number>,
 *   POST /customers?count=<number of orders>&batch=<number>, GET /sales?days=<number>&until=<day>,
 *   and POST /paid-checkout/<cart id>, with `card=refused` for a payment that fails.
 * Only for the memory that an export takes, in the apps called exports-app.ts: GET /order-items?count=<number>&way=<name>.
 * All but the first two need a session, as `authorization: Bearer <token>`. Who belongs to the staff isn't checked.
 * With `way=<name>` in the query of its URL, a request is done in another way, if the tool has one with this name.
 * GET /pool isn't part of the shop: it tells the measurement how busy the connections are.
 * The shop is in the database at SHOP_DATABASE_URL. All of this is also there below /young, from the
 * database at SHOP_YOUNG_DATABASE_URL.
 */
export async function serve(openCalls: OpenCalls): Promise<void> {
  const main = await openCalls(databaseUrl);
  let young: ReturnType<OpenCalls> | undefined;
  const shops: Shops = {
    main,
    young() {
      young ??= openCalls(youngDatabaseUrl);
      return young;
    },
  };
  // The command that started this app holds its stdin open, so the app ends with it.
  process.stdin.resume().on('end', () => process.exit());
  const { Bun: bun } = globalThis as { Bun?: Bun };
  if (bun === undefined) serveOnNode(shops);
  else serveOnBun(shops, bun);
}
