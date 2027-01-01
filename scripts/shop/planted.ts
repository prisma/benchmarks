/**
 * Shows that the check refuses what is wrong, for every tool on both runtimes. It changes a client's
 * copy of the database behind its back, so that the client gives a wrong answer, stores a wrong row, or fails.
 * It is no *.test.ts, because it needs a container and installs Prisma 8.
 */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { requireNode, requireOnlyRun } from '../tools.ts';
import { answersOf, CHECK_SIZE, problemsOf, requireNoneUnexpected } from './answers.ts';
import { type Client, prepareClients, startShop } from './clients.ts';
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
      'POST /packing as measured alone, many times at once: the orders',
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
        'new.quantity = new.quantity + 1',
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

const answersWith = (client: Client, sql: string) =>
  withFreshDatabase(async (fresh) => {
    await fresh.database.query(sql);
    const shop = await startShop(client, fresh.url);
    try {
      return await answersOf(shop, fresh);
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
      const problems = problemsOf(expected, await answersWith(client, sql));
      assert.deepEqual(
        problems.map(({ answerName }) => answerName).sort(),
        expectedProblems.toSorted(),
      );
    });
  }
}
