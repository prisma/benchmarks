import http from 'node:http';

export const databaseUrl = process.env['SHOP_DATABASE_URL'] ?? '';

/** What each tool has to do. The answers of all tools have the same fields. */
export interface Calls {
  product(id: number): PromiseLike<object | null>;
  session(token: string): PromiseLike<{ customerId: number; expiresAt: Date } | null>;
  /** 50 customers after an id, each with the latest 3 orders. */
  customerList(after: number): PromiseLike<object[]>;
  /** Turns a customer's cart into an order, and returns the order. Throws `EmptyCart`. */
  checkout(customerId: number, cartId: number): PromiseLike<object>;
}

/** The customer has no such cart, or nothing is in it, or another checkout has just taken it. */
export class EmptyCart extends Error {}

interface Line {
  productId: number;
  quantity: number;
  product: { priceCents: number };
}

/** The total and the items of an order, at the prices of now. */
export function orderOf(cart: readonly Line[]) {
  const items = cart.map(({ productId, quantity, product: { priceCents } }) => ({
    productId,
    quantity,
    priceCents,
  }));
  const totalCents = items.reduce((sum, item) => sum + item.quantity * item.priceCents, 0);
  return { totalCents, items };
}

async function customerOf(calls: Calls, request: http.IncomingMessage) {
  const token = request.headers.authorization?.replace('Bearer ', '');
  const session = token ? await calls.session(token) : null;
  return session !== null && session.expiresAt > new Date() ? session.customerId : undefined;
}

type Answer = readonly [status: number, body: unknown];

async function answer(calls: Calls, request: http.IncomingMessage): Promise<Answer> {
  const { pathname, searchParams } = new URL(request.url ?? '/', 'http://localhost');
  const [, kind, id] = pathname.split('/');
  const route = `${request.method} ${kind}`;

  if (route === 'GET products') {
    const product = await calls.product(Number(id));
    return product === null ? [404, 'No such product'] : [200, product];
  }

  const customerId = await customerOf(calls, request);
  if (customerId === undefined) return [401, 'Not logged in'];

  if (route === 'GET customers') {
    return [200, await calls.customerList(Number(searchParams.get('after')))];
  }
  if (route === 'POST checkout') return [201, await calls.checkout(customerId, Number(id))];
  return [404, 'No such page'];
}

/**
 * Serves the shop on a free port, which it prints:
 *   GET /products/<id>, GET /customers?after=<id> and POST /checkout/<cart id>.
 * All but the first need a session, as `authorization: Bearer <token>`.
 */
export function serve(calls: Calls): void {
  const server = http.createServer(async (request, response) => {
    const [status, body] = await answer(calls, request).catch((error): Answer => {
      if (error instanceof EmptyCart) return [409, 'Nothing in this cart'];
      console.error(error);
      return [500, String(error)];
    });
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(body));
  });
  // The command that started this app holds its stdin open, so the app ends with it.
  process.stdin.resume().on('end', () => process.exit());
  server.listen(0, '127.0.0.1', () => {
    const address = server.address();
    if (address !== null && typeof address === 'object') console.log(address.port);
  });
}
