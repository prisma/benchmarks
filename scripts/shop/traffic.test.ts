import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quantile } from '../report.ts';
import { REQUESTS, randomOf, type ShopRequest, trafficOf } from './traffic.ts';

const requests: ShopRequest[] = [3, 1].map((share, i) => ({
  name: `request ${i}`,
  version: 1,
  share,
  answers: /./,
  question: () => ({ method: 'GET', path: `/${i}`, status: 200 }),
}));
const stock = { customers: 1000, nextCart: () => 1 };
const traffic = (seed: string) => [
  ...trafficOf(requests, { perSecond: 100 }, 1000, stock, randomOf(seed)),
];

test('requests arrive at the asked rate and at random, whatever came before', () => {
  const dues = traffic('a').map(({ due }) => due);
  assert.ok(Math.abs(dues.length - 100_000) < 1500, `${dues.length} instead of about 100,000`);
  const gaps = dues.slice(1).map((due, i) => (due - (dues[i] ?? 0)) / 1000);
  // Of random arrivals every 10 ms on average, half come within 6.93 ms, and 5% after 29.96 ms or more.
  assert.ok(Math.abs(quantile(gaps, 0.5) - 6.93) < 0.15);
  assert.ok(Math.abs(quantile(gaps, 0.95) - 29.96) < 0.6);
});

test('each request gets its share', () => {
  const all = traffic('a');
  const first = all.filter(({ kind }) => kind === 0).length;
  assert.ok(Math.abs(first / all.length - 0.75) < 0.01);
});

test('the same seed gives the same traffic, and another one gives another', () => {
  assert.deepEqual(traffic('a'), traffic('a'));
  assert.notDeepEqual(traffic('a').slice(0, 9), traffic('b').slice(0, 9));
});

test('a cart is checked out by its customer, and only once', () => {
  let carts = 1000;
  const checkouts = trafficOf(
    REQUESTS.filter(({ name }) => name === 'checkout'),
    { atOnce: 32 },
    1,
    { customers: 1000, nextCart: () => ++carts },
    randomOf('a'),
  );
  const [first, second] = [checkouts.next().value, checkouts.next().value];
  assert.equal(first?.question.path, '/checkout/1001');
  assert.equal(first?.question.token, 'session-000000000000000000000001');
  assert.equal(second?.question.path, '/checkout/1002');
});
