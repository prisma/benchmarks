import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KINDS } from '../../shop/caller.ts';
import { type Client, ToolFailed } from './clients.ts';
import { GROWN, YOUNG } from './database.ts';
import { PLANS } from './plans.ts';
import { foreignText, type Measurement, SINGLE_CALLS } from './results.ts';
import { startCaller, withoutWrongCalls } from './single-calls.ts';
import { singleStepsOf } from './steps.ts';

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
