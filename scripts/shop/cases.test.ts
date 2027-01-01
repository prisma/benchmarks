import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexesOf, slowCasesOf, slowQuestionsOf, withoutWrongCases } from './cases.ts';
import type { Client } from './clients.ts';
import { PLANS } from './plans.ts';
import { type Measurement, plainTextOf } from './results.ts';
import { describe, slowStepsOf } from './steps.ts';
import { type RequestKind, randomOf, type Stock, trafficOf } from './traffic.ts';

const client: Client = {
  name: 'pg 1.0.0 on Node 1',
  tool: { name: 'pg', version: '1.0.0', packages: [] },
  way: { role: 'main', code: 'shop/pg/calls.ts' },
  slowQueries: { slowWaysIn: 'shop/pg/slow-ways.ts' },
  runtime: 'Node 1',
  command: [],
};
const plan = PLANS.full;
const size = plan.sizes.grown;
const stock: Stock = { size, nextCart: () => 1, useOpenOrder() {} };
const pathOf = (next: RequestKind['next'] | undefined) => next?.(stock, randomOf('one')).path;

test('each slow way has the better one beside it, in the same size and under the same conditions', () => {
  const all = slowCasesOf(client);
  const slow = all.filter(({ way }) => way?.role === 'slow way');
  assert.equal(slow.length, 12);
  for (const { request, taskSize, roundTripMs, perSecond, way } of slow) {
    const beside = all.filter(
      (each) =>
        each.way === undefined &&
        each.request.name === request.name &&
        each.taskSize.name === taskSize.name &&
        each.roundTripMs === roundTripMs &&
        each.perSecond === perSecond &&
        each.indexes === 'those of the shop',
    );
    assert.equal(beside.length, 1, `${way?.option}, ${taskSize.name}`);
  }
});

test('each missing or better index has the same request beside it, with the indexes of the shop', () => {
  const all = slowCasesOf(client);
  const others = all.filter(({ indexes }) => indexes !== 'those of the shop');
  assert.equal(others.length, 5);
  for (const other of others) {
    const beside = all.filter(
      (each) =>
        each.indexes === 'those of the shop' &&
        each.roundTripMs === 1 &&
        each.perSecond === other.perSecond &&
        each.shopName === other.shopName &&
        pathOf(each.request.next) === pathOf(other.request.next),
    );
    assert.equal(beside.length, 1, other.indexes);
  }
});

test('the same page comes from a cursor as from its number', () => {
  const pages = slowCasesOf(client).filter(({ way }) => way?.option === 'offset');
  assert.deepEqual(
    pages.map(({ request, sameAs }) => [pathOf(request.next), pathOf(sameAs)]),
    [
      ['/all-orders?page=2&way=offset', '/all-orders?before=549981'],
      ['/all-orders?page=1000&way=offset', '/all-orders?before=530021'],
    ],
  );
});

test('a server with a faster option does only the cases of the latest orders', () => {
  const some = slowCasesOf({
    ...client,
    way: { role: 'faster option', option: 'relationJoins', code: '' },
    slowQueries: {},
  });
  assert.deepEqual(
    new Set(some.map(({ request }) => request.name)),
    new Set(['customers with their latest orders']),
  );
  assert(some.every(({ way }) => way === undefined));
  assert.equal(slowCasesOf({ ...client, slowQueries: undefined } as unknown as Client).length, 0);
});

test('the first client is asked for the right answer in the main way, unless the slow way returns more', () => {
  for (const { asked, rightAnswer, way } of slowQuestionsOf(client, size)) {
    const isOwn = way.option === 'no limit';
    assert.equal(rightAnswer.path.includes('way='), isOwn, asked.path);
    assert.equal(rightAnswer.token, asked.token);
  }
});

test('a case warms up first, and then gets exactly its number of answers at the same moments in both ways', () => {
  const steps = slowStepsOf(plan, client);
  for (const [i, step] of steps.entries()) {
    assert.equal(step.step, i % 2 === 0 ? 'warm-up' : 'slow queries');
    if (i % 2 === 0) assert.equal(steps[i + 1]?.requests[0], step.requests[0]);
    else {
      const load = step.load as { perSecond: number };
      const traffic = [
        ...trafficOf(step.requests, load, step.seconds, stock, randomOf('x'), step.answers),
      ];
      assert.equal(traffic.length, 50);
      assert(traffic.every(({ due }, j) => due >= (traffic[j - 1]?.due ?? 0)));
      assert((traffic.at(-1)?.due ?? 0) < step.seconds * 1e6);
    }
  }
});

test('an index that one case changed is there again for the next one', async () => {
  const sent: string[] = [];
  const setIndexes = indexesOf({
    query: (async (sql: string) => {
      sent.push(sql);
    }) as never,
  });
  await setIndexes('those of the shop');
  assert.deepEqual(sent, []);
  await setIndexes('without the one on the customer');
  await setIndexes('without the one on the customer');
  await setIndexes('without the one on the tracking number');
  await setIndexes('those of the shop');
  assert.deepEqual(sent, [
    'drop index "Order_customerId_idx"',
    'create index "Order_customerId_idx" on "Order" ("customerId")',
    'drop index "Order_trackingNumber_idx"',
    'create index "Order_trackingNumber_idx" on "Order" ("trackingNumber")',
  ]);
});

test('a wrong answer takes the figures of that way in all sizes, and no others', () => {
  const measured = slowStepsOf(plan, client)
    .filter(({ step }) => step === 'slow queries')
    .map((step): Measurement => {
      const [about] = describe(step, { perSecond: 10 }, client, plan, 'PostgreSQL 1');
      return { ...about, figures: { perSecond: 10 } };
    });
  const question = slowQuestionsOf(client, size).find(
    ({ way }) => way.option === 'queries in a loop',
  );
  assert(question);
  const left = withoutWrongCases(measured, [
    { question, reason: 'wrong answers', details: 'so and so' },
  ]);
  const without = left.filter(({ missing }) => missing);
  assert.equal(without.length, 3);
  for (const { way, missing, figures } of without) {
    assert.equal(way.option, 'queries in a loop');
    assert.equal(figures, undefined);
    assert(missing);
    assert.equal(plainTextOf(missing.details), 'so and so');
  }
});
