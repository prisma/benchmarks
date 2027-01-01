import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { KINDS, type KindName } from '../../shop/caller.ts';
import { itemsOfNewOrders } from '../../shop/server.ts';
import { root } from '../builds.ts';
import { type Client, ToolFailed } from './clients.ts';
import { type FreshDatabase, GROWN, type MeasuredDatabase, YOUNG } from './database.ts';
import { PLANS } from './plans.ts';
import { foreignText, type Measurement, SINGLE_CALLS } from './results.ts';
import { measureSingleCalls, startCaller, withoutWrongCalls } from './single-calls.ts';
import { FILES_OF_SINGLE_CALLS, singleStepsOf } from './steps.ts';

const size = { ...YOUNG, openCarts: 1, cartsToCheckOut: 1, openOrders: 1 };
const clientWith = (script: string): Client => ({
  name: 'a planted one',
  tool: { name: 'pg', version: '1.0.0', packages: [] },
  way: { role: 'main', code: 'shop/pg/calls.ts' },
  ...{ runtime: 'Node 1', command: [] },
  singleCalls: { command: [process.execPath, '-e', script] },
});
const callerWith = (script: string) =>
  startCaller(clientWith(script), 'postgresql://nowhere', size);

test('each kind of call has a name in the results, and no other has', () => {
  assert.deepEqual([...SINGLE_CALLS].sort(), Object.keys(KINDS).sort());
});

test('each kind is measured one at a time and with ten under way, and its queries are counted once', () => {
  const waysOf = (steps: ReturnType<typeof singleStepsOf>) =>
    steps.map(({ requests: [request], load }) => `${request?.name}, ${load.atOnce}`).sort();
  assert.deepEqual(
    waysOf(singleStepsOf(PLANS.full, clientWith(''))),
    SINGLE_CALLS.flatMap((name) => [`${name}, 1`, `${name}, 10`]).sort(),
  );
  assert.equal(singleStepsOf(PLANS.full, clientWith(''), [1]).length, SINGLE_CALLS.length);
});

test('the calls ask only for rows that each shop has, also for 5,000 customers at once', () => {
  for (const { customers, products } of [YOUNG, GROWN]) {
    for (let n = 0; n < 20_000; n += 7) {
      const [id = 0] = KINDS['read 1 customer'].args(n, { customers, products });
      assert(Number(id) >= 1 && Number(id) <= customers);
      const [product = 0] = KINDS['update 1 product'].args(n, { customers, products });
      assert(Number(product) >= 1 && Number(product) <= products);
      for (const [name, count] of [
        ['read 50 customers', 50],
        ['read 5,000 customers', 5000],
      ] as const) {
        const [after] = KINDS[name].args(n, { customers, products });
        assert(Number(after) >= 0 && Number(after) + count <= customers, `${name}, ${n}`);
      }
    }
  }
});

test('no two calls store the same new product', () => {
  const shop = { customers: 5000, products: 1000 };
  const skus = Array.from({ length: 200 }, (_, n) => [
    ...KINDS['create 1 product'].args(n, shop),
    ...KINDS['create 100 products'].args(n, shop).flat(),
    ...(n % 2 === 0 ? KINDS['upsert 1 product'].args(n, shop) : []),
  ])
    .flat()
    .map((product) => (product as { sku: string }).sku);
  assert.equal(new Set(skus).size, skus.length);
});

test('a call that fails is a failure of the tool, and the next one is answered', async () => {
  const caller = callerWith(`
    let n = 0;
    require('node:readline').createInterface({ input: process.stdin }).on('line', () => {
      console.log(JSON.stringify(n++ === 0 ? { error: 'planted' } : { result: { call: 'x()', answer: 7 } }));
    });`);
  await assert.rejects(caller.ask('read 1 customer', 0), (error) => {
    assert(error instanceof ToolFailed);
    return error.message === 'planted';
  });
  assert.equal((await caller.ask('read 1 customer', 1)).answer, 7);
  caller.stop();
});

test('a process that ends says how, with the last that it wrote', async () => {
  const caller = callerWith(`
    process.stdin.once('data', () => { console.error('planted'); process.exitCode = 3; process.stdin.destroy(); });`);
  await assert.rejects(caller.ask('read 1 customer', 0), (error) => {
    assert(error instanceof ToolFailed);
    assert.match(error.message, /ended with code 3\nplanted/);
    return true;
  });
  assert.equal(caller.isRunning(), false);
});

test('a process that ends in the warm-up has failed in every kind, and each record says how', async () => {
  const client = clientWith(
    `process.stdin.once('data', () => { console.error('planted'); process.exit(3); });`,
  );
  const database = {
    ...{ pid: process.pid, version: 'PostgreSQL 1.0', network: { setRoundTrip() {} } },
  } as unknown as MeasuredDatabase;
  const fresh = { database: { query: async () => ({ rows: [] }) } } as unknown as FreshDatabase;
  const measured = await measureSingleCalls({
    ...{ client, database, fresh, loadCore: 0, plan: PLANS.short },
    caller: startCaller(client, 'postgresql://nowhere', size),
  });
  assert.equal(measured.length, 2 * SINGLE_CALLS.length);
  for (const { missing, figures } of measured) {
    assert.equal(figures, undefined);
    assert.equal(missing?.reason, 'the tool failed');
    assert.match(JSON.stringify(missing), /ended with code 3.*planted/);
  }
});

test('a line that is no reply ends the process, so that no later call gets the reply of another', async () => {
  for (const line of ['a message for developers', '{"level":"debug"}', '7', 'null']) {
    const caller = callerWith(`
      require('node:readline').createInterface({ input: process.stdin }).on('line', () => {
        console.log(${JSON.stringify(line)});
        console.log(JSON.stringify({ result: { call: 'x()', answer: 7 } }));
      });`);
    for (let n = 0; n < 2; n++) await assert.rejects(caller.ask('read 1 customer', n), ToolFailed);
  }
});

test('the file that is named for a kind has its call, with each tool', () => {
  for (const [name, { method }] of Object.entries(KINDS)) {
    for (const tool of ['pg', 'prisma7', 'prisma8']) {
      const file = `shop/${tool}/${FILES_OF_SINGLE_CALLS[name as KindName]}`;
      assert.match(
        readFileSync(join(root, file), 'utf8'),
        new RegExp(`^ +(async )?${method}(\\(|:)`, 'm'),
        `${name} in ${file}`,
      );
    }
  }
});

test('the items of a new order are found by its time, and an order with another time is an error', () => {
  const [first, second] = ['2026-01-01', '2026-01-02'].map((day) => new Date(day));
  assert(first && second);
  const item = { productId: 1, quantity: 2, priceCents: 3 };
  const orders = [{ placedAt: first, totalCents: 6, status: 'open', items: [item] }] as Parameters<
    typeof itemsOfNewOrders
  >[1];
  assert.deepEqual(itemsOfNewOrders([{ id: 9, placedAt: first }], orders), [
    { ...item, orderId: 9 },
  ]);
  assert.throws(() => itemsOfNewOrders([{ id: 9, placedAt: second }], orders), /new order 9/);
});

test('a wrong answer takes the figures of its kind of call, and a wrong stored row those of all', () => {
  const [one, another] = ['read 1 customer', 'create 1 product'].map(
    (name) => ({ task: { name, version: 1 }, figures: { perSecond: 1 } }) as unknown as Measurement,
  );
  const request = { task: { name: 'checkout', version: 1 }, figures: {} } as unknown as Measurement;
  assert(one && another);
  const missingAfter = (answerName: string) =>
    withoutWrongCalls(
      [one, another, request],
      [{ answerName, reason: 'wrong answers', details: 'planted' }],
    ).map(({ missing }) => missing);
  const wrong = { reason: 'wrong answers', details: foreignText('planted') };
  assert.deepEqual(missingAfter('read 1 customer, call 2'), [wrong, undefined, undefined]);
  assert.deepEqual(missingAfter('the stored products and orders'), [wrong, wrong, undefined]);
});
