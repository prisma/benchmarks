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
  CART_WITH_ADDED_PRODUCT,
  CHECK_SIZE,
  problemsOf,
  requireNoneUnexpected,
  serverInOtherWays,
  slowAnswersOf,
  slowProblemsOf,
} from './answers.ts';
import { type Client, prepareClients, type ShopServer, startShop, youngShopOf } from './clients.ts';
import { type FreshDatabase, ordersIn, prepareDatabase } from './database.ts';
import { SINGLE_CALLS, type Way } from './results.ts';
import { singleAnswersOf, startCaller } from './single-calls.ts';
import { productInOpenCart, tokenOf, trackingNumberOf } from './traffic.ts';

const CUSTOMER = 3;
const [firstAdded, secondAdded] = [1, 5].map((line) =>
  productInOpenCart(CHECK_SIZE, CUSTOMER, line),
);
/** Those of the large category come first. */
const productOf = (n: number) => CHECK_SIZE.largeCategory + n;
const lastSent = ordersIn(CHECK_SIZE) - CHECK_SIZE.openOrders;

const trigger = (name: string, event: string, when: string, action: string) => `
  create function ${name}() returns trigger language plpgsql as
    $$ begin ${action}; return new; end $$;
  create trigger ${name} ${event} for each row when (${when}) execute function ${name}();`;

const PLANTED = [
  {
    what: 'a wrong answer to each request',
    sql: `
      update "Product" set description = 'planted' where id = ${productOf(499)};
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
      `GET /products/${productOf(499)}`,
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
        `new."productId" = ${productOf(35)}`,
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
    sql: trigger(
      'planted',
      'after update on "Product"',
      `new.id = ${productOf(872)}`,
      `raise 'planted'`,
    ),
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

const singleAnswersWith = (client: Client, sql: string) =>
  withFreshDatabase(async (fresh) => {
    await fresh.database.query(sql);
    const caller = startCaller(client, fresh.url, fresh.size);
    return singleAnswersOf(caller, fresh).finally(caller.stop);
  });

const [reference] = clients;
assert(reference);
// Before the first test(), which would start during an await and use the same database.
const expected = requireNoneUnexpected(await answersWith(reference, ''));
const expectedOfCalls = requireNoneUnexpected(await singleAnswersWith(reference, ''));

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

const WITHOUT_SERVER = [
  {
    what: 'a wrong answer to each single call',
    sql: `
      update "Customer" set name = name || ' planted';
      update "Order" set "totalCents" = "totalCents" + 1;
      ${trigger(
        'planted_product',
        'before insert or update on "Product"',
        'true',
        'new."priceCents" = new."priceCents" + 1',
      )}`,
    // What the bulk create answers is only a number, so its mistake is among what was stored.
    expectedKinds: [
      ...SINGLE_CALLS.filter((name) => name !== 'create 100 products'),
      'the stored products and orders',
    ],
  },
  {
    what: 'a wrong stored row of the bulk create, whose answer is right,',
    sql: trigger(
      'planted_product',
      'before insert on "Product"',
      `new.sku like 'NEW-1000000002-%'`,
      'new.stock = new.stock - 1',
    ),
    expectedKinds: ['the stored products and orders'],
  },
];
for (const client of clients.filter(({ singleCalls }) => singleCalls)) {
  for (const { what, sql, expectedKinds } of WITHOUT_SERVER) {
    test(`${what} of ${client.name} is refused`, async () => {
      const problems = problemsOf(expectedOfCalls, await singleAnswersWith(client, sql));
      const kinds = problems.map(({ answerName }) => answerName.replace(/, call \d+$/, ''));
      assert.deepEqual([...new Set(kinds)].sort(), expectedKinds.toSorted());
    });
  }
}

/** Its usual ways are right, and each of its other ways has a mistake, which planted-ways-app.ts describes. */
const clientWithWrongWays: Client = {
  ...reference,
  name: 'pg with wrong other ways',
  way: { role: 'main', code: '' },
  otherWays: {
    'add to cart': { role: 'faster option', option: 'no lookup', code: '' },
    'product page': { role: 'faster option', option: 'three reads at once', code: '' },
    'customers with their latest orders': {
      ...{ role: 'faster option', option: 'orders in raw SQL', code: '' },
    },
    category: { role: 'faster option', option: 'links counted', code: '' },
    checkout: { role: 'faster option', option: 'fewer calls', code: '' },
    'next order to pack': { role: 'faster option', option: 'one statement', code: '' },
  },
  slowQueries: {
    slowWaysIn: 'scripts/shop/planted-ways-app.ts',
    withoutCustomerIndex: { role: 'main', option: 'orders in a second statement', code: '' },
    idsFirst: { role: 'faster option', option: 'ids first', code: '' },
    ordersInSql: { role: 'faster option', option: 'orders in raw SQL', code: '' },
    fasterWritesIn: 'scripts/shop/planted-ways-app.ts',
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
    assert(
      names.every((name) =>
        /products|categories|checkout|cart|stored|packing|customers/.test(name),
      ),
    );
    for (const name of [
      'GET /categories/1?page=1',
      `GET /products/${productOf(499)}`,
      `GET /customers?after=77 with the session token ${tokenOf(1)}`,
      'POST /cart while the cart is emptied',
      'two checkouts of one cart at once: their statuses',
      'POST /packing many times at once: the orders',
    ]) {
      assert(names.includes(name), `${name} is not among ${names.join(', ')}`);
    }
  });
}

test('a product that is lost because its cart is bought at the same moment is noticed', async () => {
  const { 'add to cart': adding } = clientWithWrongWays.otherWays ?? {};
  assert(adding);
  const client = { ...clientWithWrongWays, otherWays: { 'add to cart': adding } };
  const names = problemsOf(
    expected,
    await answersWith(client, '', (server) => serverInOtherWays(server)),
  ).map(({ answerName }) => answerName);
  assert(
    names.includes(
      'POST /cart for a product in the cart while it is bought: what is then ordered or in it',
    ),
    names.join(', '),
  );
});

test('a check that fails during a checkout leaves no connection behind, so the next tool can be checked', async () => {
  const planted = new Error('planted');
  const failing = (server: ShopServer): ShopServer => ({
    ...server,
    // That customer's cart is checked out only while a product is added to it.
    ask: (method, path, token) =>
      path === `/checkout/${CART_WITH_ADDED_PRODUCT}`
        ? Promise.reject(planted)
        : server.ask(method, path, token),
  });
  await assert.rejects(answersWith(reference, '', failing), planted);
  assert.deepEqual(problemsOf(expected, await answersWith(reference, '')), []);
});

test('wrong slow ways are refused, each in every size, and the main ways beside them are not', async () => {
  const withServerOf = <T>(
    client: Client,
    use: (shop: ShopServer, fresh: FreshDatabase) => Promise<T>,
  ) =>
    withFreshDatabase(async (fresh) => {
      const shop = await startShop(client, fresh.url);
      try {
        return await use(shop, fresh);
      } finally {
        shop.stop();
      }
    });
  const right = requireNoneUnexpected(
    await withServerOf(reference, (shop, fresh) => slowAnswersOf(shop, fresh, 'rightAnswer')),
  );
  assert.deepEqual(
    await withServerOf(reference, (shop, fresh) => slowProblemsOf(shop, fresh, right)),
    [],
  );
  const problems = await withServerOf(clientWithWrongWays, (shop, fresh) =>
    slowProblemsOf(shop, fresh, right),
  );
  const found = new Set(
    problems.map(({ question: { task, way }, reason }) => `${task}, ${way.option}, ${reason}`),
  );
  assert.deepEqual([...found].sort(), [
    'add new products, creates in a loop, wrong answers',
    'all orders, concurrent lookups, wrong answers',
    'all orders, ids first, wrong answers',
    'all orders, offset, wrong answers',
    'category, no limit, wrong answers',
    'check out with a payment, payment in the transaction, wrong answers',
    'customers with their latest orders, no limit, wrong answers',
    'customers with their latest orders, orders in a second statement, wrong answers',
    'customers with their latest orders, orders in raw SQL, wrong answers',
    'customers with their latest orders, queries in a loop, wrong answers',
    'import a customer, three creates, wrong answers',
    'load a price list, one SQL statement, wrong answers',
    'sales by day, adding up in the app, wrong answers',
  ]);
  const sizesFoundOf = (option: Way['option']) =>
    problems
      .filter(({ question }) => question.way.option === option)
      .map(({ answerName }) => answerName);
  const ofLongHistories = `after=${CHECK_SIZE.customers}&`;
  const withLoop = sizesFoundOf('queries in a loop');
  for (const size of ['limit=10&', 'limit=50&', ofLongHistories]) {
    assert(
      withLoop.some((name) => name.includes(size)),
      size,
    );
  }
  const withoutLimit = sizesFoundOf('no limit');
  for (const size of ['/categories/21', ofLongHistories]) {
    assert(
      withoutLimit.some((name) => name.includes(size)),
      size,
    );
  }
});
