import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexesOf, slowCasesOf, slowQuestionsOf, withoutWrongCases } from './cases.ts';
import type { Client } from './clients.ts';
import { PLANS } from './plans.ts';
import { foreignText, type Measurement, plainTextOf, type Way } from './results.ts';
import { describe, type PlannedStep, seedOf, slowStepsOf } from './steps.ts';
import { type Load, type RequestKind, randomOf, type Stock, trafficOf } from './traffic.ts';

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
const stock: Stock = { size, nextCart: () => 1, useOpenOrder() {}, nextBatch: () => 1 };
const trafficIn = (step: PlannedStep) => {
  const load = step.load as Load;
  const random = randomOf(seedOf('a run', step, load));
  return [...trafficOf(step.requests, load, step.seconds, stock, random, step.answers)];
};
const isMainWay = ({ way }: { readonly way?: Way }) => way === undefined || way.role === 'main';
const isPayment = (requests: readonly RequestKind[]) =>
  requests.some(({ name }) => name === 'check out with a payment');
const READS = /^(customers|category|all orders|order by|sales)/;
const WRITES = /^(add new|load a|import a)/;
const pathOf = (next: RequestKind['next'] | undefined) => next?.(stock, randomOf('one')).path;

test('each slow way has the better one beside it, in the same size and under the same conditions', () => {
  const all = slowCasesOf(client);
  const slow = all.filter(({ way }) => way?.role === 'slow way');
  assert.equal(slow.length, 20);
  for (const { request, taskSize, roundTripMs, perSecond, way, indexes } of slow) {
    const beside = all.filter(
      (each) =>
        isMainWay(each) &&
        each.request.name === request.name &&
        each.taskSize.name === taskSize.name &&
        each.roundTripMs === roundTripMs &&
        each.perSecond === perSecond &&
        each.indexes === indexes,
    );
    assert.equal(beside.length, 1, `${way?.option}, ${taskSize.name}`);
  }
});

test('each missing or better index has the same request beside it, with the indexes of the shop', () => {
  const all = slowCasesOf(client);
  const others = all.filter((each) => isMainWay(each) && each.indexes !== 'those of the shop');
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
  const questions = slowQuestionsOf(client, size);
  for (const { asked, rightAnswer, way } of questions) {
    const isOwn = way.option === 'no limit';
    assert.equal(rightAnswer.path.includes('way='), isOwn, asked.path);
    // Each payment has a cart of its own, and so a customer of its own.
    if (!asked.path.startsWith('/paid-checkout')) assert.equal(rightAnswer.token, asked.token);
  }
  const numbers = questions.flatMap(({ asked, rightAnswer }) =>
    [asked, rightAnswer].flatMap(({ path }) => /(batch=|paid-checkout\/)\d+/.exec(path)?.[0] ?? []),
  );
  assert(numbers.length >= 20);
  assert.equal(new Set(numbers).size, numbers.length);
  const firstWrite = questions.findIndex(({ asked }) => asked.method === 'POST');
  assert(questions.slice(firstWrite).every(({ asked }) => asked.method === 'POST'));
});

test('a case warms up first, and then gets its number of answers, none of which is due soon after another', () => {
  const steps = slowStepsOf(plan, client).filter(({ requests }) => !isPayment(requests));
  for (const [i, step] of steps.entries()) {
    assert.equal(step.step, i % 2 === 0 ? 'warm-up' : 'slow queries');
    if (i % 2 === 0) assert.equal(steps[i + 1]?.requests[0], step.requests[0]);
    else {
      const moments = trafficIn(step).map(({ due }) => due / 1e6);
      const isUsualWayOfNewTask = step.way?.role === 'main' && step.roundTripMs === 1;
      assert.equal(moments.length, isUsualWayOfNewTask ? 250 : 50);
      assert((moments.at(-1) ?? 0) < step.seconds);
      const part = step.seconds / moments.length;
      assert(moments.every((due, j) => j === 0 || due - (moments[j - 1] ?? 0) > part / 2 - 1e-5));
    }
  }
});

test('adding 100 products is asked for less often than every other case with 100 rows', () => {
  const rates = new Set(
    slowStepsOf(plan, client)
      .filter(({ step, taskSize }) => step === 'slow queries' && taskSize?.name === '100 products')
      .map(({ requests, load }) => `${requests[0]?.name}: ${JSON.stringify(load)}`),
  );
  assert.deepEqual([...rates].sort(), [
    'add new products: {"perSecond":3}',
    'load a price list: {"perSecond":5}',
  ]);
});

test('the payments come last, each beside product pages', () => {
  const steps = slowStepsOf(plan, client);
  const first = steps.findIndex(({ requests }) => isPayment(requests));
  assert.equal(steps.length - first, 8);
  const beside = steps.slice(first).filter(({ step }) => step !== 'warm-up');
  assert.deepEqual(
    beside.map(({ load }) => 'perSecond' in load && load.perSecond).sort(),
    [20, 20, 60, 60],
  );
  for (const step of beside) {
    const pages = trafficIn(step).filter(({ request }) => request.path.startsWith('/products/'));
    assert(pages.length > 200 && pages.length < 400, String(pages.length));
  }
  const writes = steps.findIndex(({ requests }) => WRITES.test(requests[0]?.name ?? ''));
  const reads = steps.findLastIndex(({ requests }) => READS.test(requests[0]?.name ?? ''));
  assert(reads < writes && writes < first);
});

test('a case that writes warms up with as many requests in both ways, and all others for as long as planned', () => {
  const steps = slowStepsOf(plan, client);
  const warmUps = steps.filter(({ step }) => step === 'warm-up');
  for (const { requests, answers, taskSize } of warmUps) {
    const name = requests[0]?.name ?? '';
    const isLarge = /^(100 products|20 orders)$/.test(taskSize?.name ?? '');
    const expected = isPayment(requests) ? 150 : isLarge ? 100 : 500;
    assert.equal(answers, READS.test(name) ? undefined : expected, name);
  }
  assert(warmUps.some(({ answers }) => answers === 500));
});

test('the product pages beside payments name the code that they come from', () => {
  const step = slowStepsOf(plan, client).findLast(({ requests }) => isPayment(requests));
  assert(step);
  const all = describe(step, step.load as Load, client, plan, 'PostgreSQL 1');
  const codeOf = (task: string) => all.find((each) => each.task.name === task)?.way.code;
  assert.equal(codeOf('product page'), 'shop/pg/calls.ts');
  assert.match(codeOf('check out with a payment') ?? '', /(more-calls|slow-ways)\.ts$/);
});

test('both ways of a case get the same requests at the same moments', () => {
  const steps = slowStepsOf(plan, client).filter(({ step }) => step === 'slow queries');
  const inSlowWay = steps.filter(({ way }) => way?.role === 'slow way');
  assert.equal(inSlowWay.length, 18);
  for (const slow of inSlowWay) {
    const better = steps.find(
      (each) =>
        isMainWay(each) &&
        each.indexes === slow.indexes &&
        'perSecond' in each.load &&
        'perSecond' in slow.load &&
        each.load.perSecond === slow.load.perSecond &&
        each.roundTripMs === slow.roundTripMs &&
        each.requests[0]?.name === slow.requests[0]?.name &&
        each.taskSize?.name === slow.taskSize?.name,
    );
    assert(better);
    const [one, other] = [slow, better].map(trafficIn);
    const label = `${slow.way?.option}, ${slow.taskSize?.name}`;
    assert.deepEqual(
      one?.map(({ due }) => Math.round(due / 1000)),
      // The usual way of a task that exists only for a pattern gets more of them.
      other?.slice(0, one?.length).map(({ due }) => Math.round(due / 1000)),
      label,
    );
    if (other?.length !== one?.length) continue;
    assert.deepEqual(
      one?.map(({ request }) => request.token),
      other?.map(({ request }) => request.token),
      label,
    );
    // The others name a page in another way.
    if (!/all-orders\?page|categories/.test(one?.[0]?.request.path ?? '')) {
      assert.deepEqual(
        one?.map(({ request }) => request.path.replace(/&way=.*/, '')),
        other?.map(({ request }) => request.path),
        label,
      );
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
  assert.equal(without.length, 4);
  for (const { way, missing, figures } of without) {
    assert.equal(way.option, 'queries in a loop');
    assert.equal(figures, undefined);
    assert(missing);
    assert.equal(plainTextOf(missing.details), 'so and so');
  }

  // If too many requests had failed before, the reason changes, and their number stays.
  const failedRequests = { failed: 2, sent: 4, firstFailure: foreignText('no answer') };
  const failed = measured.map(({ figures: _, ...each }): Measurement => {
    const details = foreignText('2 of 4 requests failed');
    return { ...each, missing: { reason: 'the tool failed', details, failedRequests } };
  });
  const after = withoutWrongCases(failed, [
    { question, reason: 'wrong answers', details: 'so and so' },
  ]);
  const wrong = after.filter(({ missing }) => missing?.reason === 'wrong answers');
  assert.equal(wrong.length, 4);
  for (const { missing } of wrong) {
    assert.deepEqual(missing?.details, foreignText('so and so'));
    assert.deepEqual(missing?.failedRequests, failedRequests);
  }
});
