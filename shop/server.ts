import http from 'node:http';
import { poolState } from './pool.ts';

export const databaseUrl = process.env['SHOP_DATABASE_URL'] ?? '';

/** What each tool has to do. The answers of all tools have the same fields. */
export interface Calls {
  product(id: number): PromiseLike<object | null>;
  session(token: string): PromiseLike<{ customerId: number; expiresAt: Date } | null>;
  /** 50 customers after an id, each with the latest 3 orders. */
  customerList(after: number): PromiseLike<object[]>;
  /** Turns a customer's cart into an order, and returns the order. Throws `CheckoutRefused`. */
  checkout(customerId: number, cartId: number): PromiseLike<object>;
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

async function customerIdOf(calls: Calls, { authorization }: ShopRequest) {
  const token = authorization?.replace('Bearer ', '');
  const session = token ? await calls.session(token) : null;
  return session !== null && session.expiresAt > new Date() ? session.customerId : undefined;
}

type Answer = readonly [status: number, body: unknown];

async function route(calls: Calls, request: ShopRequest): Promise<Answer> {
  const { pathname, searchParams } = new URL(request.url ?? '/', 'http://localhost');
  const [, kind, id] = pathname.split('/');
  const page = `${request.method} ${kind}`;

  if (page === 'GET products') {
    const product = await calls.product(Number(id));
    return product === null ? [404, 'No such product'] : [200, product];
  }

  if (page === 'GET pool') return [200, poolState()];

  const customerId = await customerIdOf(calls, request);
  if (customerId === undefined) return [401, 'Not logged in'];

  if (page === 'GET customers') {
    return [200, await calls.customerList(Number(searchParams.get('after')))];
  }
  if (page === 'POST checkout') return [201, await calls.checkout(customerId, Number(id))];
  return [404, 'No such page'];
}

async function answer(calls: Calls, request: ShopRequest): Promise<Answer> {
  try {
    return await route(calls, request);
  } catch (error) {
    if (error instanceof CheckoutRefused) return [409, 'This cart is empty or has changed'];
    console.error(error);
    return [500, String(error)];
  }
}

const hostname = '127.0.0.1';

function serveOnNode(calls: Calls): void {
  const server = http.createServer(async ({ method, url, headers }, response) => {
    const { authorization } = headers;
    const [status, body] = await answer(calls, { method, url, authorization });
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

function serveOnBun(calls: Calls, bun: Bun): void {
  const { port } = bun.serve({
    port: 0,
    hostname,
    async fetch({ method, url, headers }) {
      const authorization = headers.get('authorization');
      const [status, body] = await answer(calls, { method, url, authorization });
      return Response.json(body, { status });
    },
  });
  console.log(port);
}

/**
 * Serves the shop on a free port, which it prints, with the web server that each runtime has:
 *   GET /products/<id>, GET /customers?after=<id> and POST /checkout/<cart id>.
 * All but the first need a session, as `authorization: Bearer <token>`.
 * GET /pool isn't part of the shop: it tells the measurement how busy the connections are.
 */
export function serve(calls: Calls): void {
  // The command that started this app holds its stdin open, so the app ends with it.
  process.stdin.resume().on('end', () => process.exit());
  const { Bun: bun } = globalThis as { Bun?: Bun };
  if (bun === undefined) serveOnNode(calls);
  else serveOnBun(calls, bun);
}
