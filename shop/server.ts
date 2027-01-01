import http from 'node:http';
import { poolState } from './pool.ts';

const { SHOP_DATABASE_URL: databaseUrl = '', SHOP_YOUNG_DATABASE_URL: youngDatabaseUrl = '' } =
  process.env;

export const CATEGORY_PAGE_SIZE = 20;

/** Opens the database at an address, and returns the calls to it. */
export type OpenCalls = (databaseUrl: string) => Calls | Promise<Calls>;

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
  /** The same by the number of the page. Only a slow way has it. */
  allOrdersOnPage?(page: number): PromiseLike<object[]>;
  orderWithTrackingNumber(trackingNumber: string): PromiseLike<object | null>;
  /** Other ways to do some of these tasks, with the same results. A request names the one that it wants. */
  readonly otherWays?: Readonly<Record<string, Partial<Calls>>>;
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
  readonly main: Calls;
  /** Opens the young shop with the first request to it. */
  young(): Calls | Promise<Calls>;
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
  const calls = { session: usual.session, ...other } as Calls;

  if (page === 'GET products')
    return foundOr404(await calls.product(Number(id)), 'No such product');
  if (page === 'GET categories')
    return [200, await calls.productsInCategory(Number(id), numberOf('page'))];
  if (page === 'GET pool') return [200, poolState(isYoung ? youngDatabaseUrl : databaseUrl)];

  const session = await sessionOf(calls, request);
  if (session === undefined) return [401, 'Not logged in'];
  const { customerId, cartId } = session;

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
    case 'GET tracking':
      return foundOr404(
        await calls.orderWithTrackingNumber(id),
        'No order has this tracking number',
      );
    default:
      return [404, 'No such page'];
  }
}

async function answer(shops: Shops, request: ShopRequest): Promise<Answer> {
  try {
    return await route(shops, request);
  } catch (error) {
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

function serveOnBun(shops: Shops, bun: Bun): void {
  const { port } = bun.serve({
    port: 0,
    hostname,
    async fetch({ method, url, headers }) {
      const authorization = headers.get('authorization');
      const [status, body] = await answer(shops, { method, url, authorization });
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
