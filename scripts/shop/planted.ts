/**
 * Shows that the check refuses what is wrong, for every tool on both runtimes. It changes a client's
 * copy of the database behind its back, so that the client gives a wrong answer or stores a wrong row.
 * It is no *.test.ts, because it needs a container and installs Prisma 8.
 */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { requireNode, requireOnlyRun } from '../tools.ts';
import { answersOf, CUSTOMERS, problemsOf } from './answers.ts';
import { type Client, prepareClients, startShop } from './clients.ts';
import { openShop } from './database.ts';

const PLANTED = [
  {
    what: 'a wrong answer',
    sql: `update "Product" set "priceCents" = "priceCents" + 1 where id = 499`,
    found: ['GET /products/499'],
  },
  {
    what: 'a wrong stored row',
    sql: `create function one_more() returns trigger language plpgsql as
            $$ begin new.quantity = new.quantity + 1; return new; end $$;
          create trigger planted before insert on "OrderItem" for each row
            when (new."orderId" % 7 = 0) execute function one_more()`,
    found: ['stored orders'],
  },
];

requireNode();
await requireOnlyRun();
const clients = await prepareClients(['latest']);
const withCopy = await openShop(CUSTOMERS);
// The connection to PostgreSQL would keep this process alive.
after(() => setImmediate(() => process.exit()));

const answersWith = (client: Client, sql: string) =>
  withCopy(async ({ url, database }) => {
    await database.query(sql);
    const shop = await startShop(client, url);
    try {
      return await answersOf(shop, database);
    } finally {
      shop.stop();
    }
  });

const [reference] = clients;
assert(reference);
const expected = await answersWith(reference, '');

for (const client of clients) {
  for (const { what, sql, found } of PLANTED) {
    test(`${what} of ${client.name} is refused`, async () => {
      const problems = problemsOf(expected, await answersWith(client, sql));
      assert.deepEqual(
        problems.map((problem) => problem.split('\n')[0]),
        found,
      );
    });
  }
}
