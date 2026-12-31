/**
 * Shows that the check refuses what is wrong, for every tool on both runtimes. It changes a client's
 * copy of the database behind its back, so that the client gives a wrong answer, stores a wrong row, or fails.
 * It is no *.test.ts, because it needs a container and installs Prisma 8.
 */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { requireNode, requireOnlyRun } from '../tools.ts';
import { answersOf, CUSTOMER_COUNT, problemsOf } from './answers.ts';
import { type Client, prepareClients, startShop } from './clients.ts';
import { prepareDatabase } from './database.ts';

const PLANTED = [
  {
    what: 'a wrong answer',
    sql: `update "Product" set "priceCents" = "priceCents" + 1 where id = 499`,
    expectedProblems: ['GET /products/499'],
  },
  {
    what: 'a wrong stored row',
    sql: `create function one_more() returns trigger language plpgsql as
            $$ begin new.quantity = new.quantity + 1; return new; end $$;
          create trigger planted before insert on "OrderItem" for each row
            when (new."productId" = 35) execute function one_more()`,
    expectedProblems: ['stored orders'],
  },
  {
    what: 'a failed checkout of a cart that changes meanwhile',
    sql: `create function fail() returns trigger language plpgsql as
            $$ begin raise 'planted'; end $$;
          create trigger planted after update on "Product" for each row
            when (new.id = 372) execute function fail()`,
    expectedProblems: [
      'POST /checkout/28, while the cart changed, was answered with 500 instead of 201',
    ],
  },
];

requireNode();
await requireOnlyRun();
const clients = await prepareClients(['latest']);
const withFreshDatabase = await prepareDatabase({
  customers: CUSTOMER_COUNT,
  carts: CUSTOMER_COUNT,
});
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
const expected = await answersWith(reference, '');

for (const client of clients) {
  for (const { what, sql, expectedProblems } of PLANTED) {
    test(`${what} of ${client.name} is refused`, async () => {
      const problems = await answersWith(client, sql).then(
        (answers) => problemsOf(expected, answers),
        (error) => [error.message],
      );
      assert.deepEqual(
        problems.map((problem) => problem.split('\n')[0]),
        expectedProblems,
      );
    });
  }
}
