/**
 * Shows that the check refuses what is wrong, for every tool on both runtimes. It changes a client's
 * copy of the database behind its back, so that the client gives a wrong answer, stores a wrong row, or fails.
 * It is no *.test.ts, because it needs a container and installs Prisma 8.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { root } from '../builds.ts';
import { requireNode, requireOnlyRun } from '../tools.ts';
import {
  answersOf,
  CHECK_SIZE,
  problemsOf,
  requireNoneUnexpected,
  serverInOtherWays,
  slowAnswersOf,
  slowProblemsOf,
} from './answers.ts';
import { type Client, prepareClients, type ShopServer, startShop, youngShopOf } from './clients.ts';
import { ordersIn, prepareDatabase } from './database.ts';
import { productInOpenCart, tokenOf, trackingNumberOf } from './traffic.ts';

const CUSTOMER = 3;
const [firstAdded, secondAdded] = [1, 5].map((line) =>
  productInOpenCart(CHECK_SIZE, CUSTOMER, line),
);
const lastSent = ordersIn(CHECK_SIZE) - CHECK_SIZE.openOrders;

const trigger = (name: string, event: string, when: string, action: string) => `
  create function ${name}() returns trigger language plpgsql as
    $$ begin ${action}; return new; end $$;
  create trigger ${name} ${event} for each row when (${when}) execute function ${name}();`;

const PLANTED = [
  {
    what: 'a wrong answer to each request',
    sql: `
      update "Product" set description = 'planted' where id = 499;
      update "Picture" set alt = 'planted' where position = 1 and "productId" =
        (select max("productId") from "ProductCategory" where "categoryId" = 1);
      update "Product" set name = 'planted' where id = ${firstAdded};
      update "OrderItem" set quantity = quantity + 1 where "orderId" =
        (select max(id) from "Order" where "customerId" = 10);
      update "Order" set "placedAt" = now() where id =
        (select max(id) from "Order" where "customerId" = 100);
      update "Order" set "totalCents" = "totalCents" + 1 where id =
        (select min(id) from "Order" where "customerId" = 2510);
      update "Order" set "placedAt" = now() where id in (${lastSent - 1}, ${lastSent}, ${lastSent + 5}, ${lastSent + 25});
      ${trigger(
        'planted',
        'before insert on "Order"',
        `new."customerId" = ${CUSTOMER}`,
        'new."totalCents" = new."totalCents" + 1',
      )}`,
    expectedProblems: [
      'GET /products/499',
      'GET /categories/1?page=1',
      `GET /orders with the session token ${tokenOf(10)}`,
      `GET /customers?after=77 with the session token ${tokenOf(1)}`,
      `GET /spending?after=2500 with the session token ${tokenOf(1)}`,
      `GET /all-orders?before=${lastSent} with the session token ${tokenOf(1)}`,
      `GET /tracking/${trackingNumberOf(lastSent)} with the session token ${tokenOf(1)}`,
      `POST /cart/${firstAdded} for customer ${CUSTOMER}`,
      `POST /cart/${secondAdded} for customer ${CUSTOMER}`,
      'POST /packing many times at once: the orders',
      "the stored orders with the status 'packing', and how many have each status",
      `POST /checkout/${CUSTOMER}`,
      'stored orders',
    ],
  },
  {
    what: 'a wrong stored row of each request that writes',
    sql: `
      ${trigger(
        'planted_cart',
        'after insert or update on "CartItem"',
        `new."productId" = ${firstAdded}`,
        'update "CartItem" set quantity = quantity + 1 where "cartId" = 4001',
      )}
      ${trigger(
        'planted_packing',
        'after update on "Order"',
        `new.id = ${lastSent + 5} and new.status = 'packing'`,
        `update "Order" set status = 'shipped' where id = 100`,
      )}
      ${trigger(
        'planted_order',
        'before insert on "OrderItem"',
        'new."productId" = 35',
        'new."priceCents" = new."priceCents" + 1',
      )}`,
    expectedProblems: [
      'stored lines of carts to which products were added, and how many there are in all',
      "the stored orders with the status 'packing', and how many have each status",
      'stored orders',
    ],
  },
  {
    what: 'a failed checkout of a cart that changes meanwhile',
    sql: trigger('planted', 'after update on "Product"', 'new.id = 872', `raise 'planted'`),
    expectedProblems: [
      'a product added to a cart during its checkout: all lines then in the order or the cart',
    ],
  },
];

requireNode();
await requireOnlyRun();
const clients = await prepareClients(['latest']);
const withFreshDatabase = await prepareDatabase(CHECK_SIZE);
// The connection to PostgreSQL would keep this process alive.
after(() => setImmediate(() => process.exit()));

const serverInMainWay = (shop: ShopServer) => shop;
const answersWith = (
  client: Client,
  sql: string,
  chooseWays: (shop: ShopServer) => ShopServer | undefined = serverInMainWay,
) =>
  withFreshDatabase(async (fresh) => {
    await fresh.database.query(sql);
    const shop = await startShop(client, fresh.url, { youngDatabaseUrl: fresh.url });
    try {
      return await answersOf(chooseWays(shop) ?? shop, fresh);
    } finally {
      shop.stop();
    }
  });

const [reference] = clients;
assert(reference);
const expected = requireNoneUnexpected(await answersWith(reference, ''));

for (const client of clients) {
  for (const { what, sql, expectedProblems } of PLANTED) {
    test(`${what} of ${client.name} is refused`, async () => {
      const hasOtherWays = client.otherWays ?? client.requestsWithOptionOnlyAlone;
      for (const chooseWays of hasOtherWays
        ? [serverInMainWay, serverInOtherWays]
        : [serverInMainWay]) {
        const answers = await answersWith(client, sql, chooseWays);
        assert.deepEqual(
          problemsOf(expected, answers)
            .map(({ answerName }) => answerName)
            .sort(),
          expectedProblems.toSorted(),
        );
      }
    });
  }
}

/** Its usual ways are right, and each of its other ways has a mistake, which planted-ways-app.ts describes. */
const clientWithWrongWays: Client = {
  ...reference,
  name: 'pg with wrong other ways',
  way: { role: 'main', code: '' },
  otherWays: {
    category: { role: 'faster option', option: 'links counted', code: '' },
    checkout: { role: 'faster option', option: 'fewer calls', code: '' },
    'next order to pack': { role: 'faster option', option: 'one statement', code: '' },
  },
  slowQueries: {
    slowWaysIn: 'scripts/shop/planted-ways-app.ts',
    withoutCustomerIndex: { role: 'main', option: 'orders in a second statement', code: '' },
  },
  command: [process.execPath, join(root, 'scripts/shop/planted-ways-app.ts')],
};

for (const [where, shopOf] of [
  ['the main shop', serverInMainWay],
  ['the young shop', youngShopOf],
] as const) {
  test(`wrong other ways are refused in ${where}, and only they`, async () => {
    const usual = await answersWith(clientWithWrongWays, '', shopOf);
    assert.deepEqual(problemsOf(expected, usual), []);
    const inThem = await answersWith(clientWithWrongWays, '', (server) =>
      serverInOtherWays(shopOf(server)),
    );
    const names = problemsOf(expected, inThem).map(({ answerName }) => answerName);
    assert(names.every((name) => /categories|checkout|cart|stored|packing/.test(name)));
    for (const name of [
      'GET /categories/1?page=1',
      'two checkouts of one cart at once: their statuses',
      'POST /packing many times at once: the orders',
    ]) {
      assert(names.includes(name), `${name} is not among ${names.join(', ')}`);
    }
  });
}

test('wrong slow ways are refused, each in every size, and the main ways beside them are not', async () => {
  const withServerOf = <T>(client: Client, use: (shop: ShopServer) => Promise<T>) =>
    withFreshDatabase(async ({ url }) => {
      const shop = await startShop(client, url);
      try {
        return await use(shop);
      } finally {
        shop.stop();
      }
    });
  const right = requireNoneUnexpected(
    await withServerOf(reference, (shop) => slowAnswersOf(shop, CHECK_SIZE, 'rightAnswer')),
  );
  assert.deepEqual(
    await withServerOf(reference, (shop) => slowProblemsOf(shop, CHECK_SIZE, right)),
    [],
  );
  const problems = await withServerOf(clientWithWrongWays, (shop) =>
    slowProblemsOf(shop, CHECK_SIZE, right),
  );
  const found = new Set(
    problems.map(({ question: { task, way }, reason }) => `${task}, ${way.option}, ${reason}`),
  );
  assert.deepEqual([...found].sort(), [
    'all orders, concurrent lookups, wrong answers',
    'all orders, offset, wrong answers',
    'category, no limit, wrong answers',
    'customers with their latest orders, no limit, wrong answers',
    'customers with their latest orders, orders in a second statement, wrong answers',
    'customers with their latest orders, queries in a loop, wrong answers',
  ]);
  const sizesOfLoop = problems.filter(
    ({ question }) => question.way.option === 'queries in a loop',
  );
  assert(sizesOfLoop.some(({ answerName }) => answerName.includes('limit=10&')));
  assert(sizesOfLoop.some(({ answerName }) => answerName.includes('limit=50&')));
});
