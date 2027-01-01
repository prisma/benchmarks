import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quantile } from '../report.ts';
import { ordersIn, type Size, YOUNG } from './database.ts';
import { productInOpenCart, REQUESTS, type RequestKind, randomOf, trafficOf } from './traffic.ts';

const requests: RequestKind[] = [3, 1].map((share, i) => ({
  name: i === 0 ? 'product page' : 'category',
  version: 1,
  share,
  answerNames: /./,
  next: () => ({ method: 'GET', path: `/${i}`, status: 200 }),
}));
const size: Size = {
  ...YOUNG,
  customers: 1000,
  largeCategory: 300,
  openCarts: 5000,
  cartsToCheckOut: 2000,
  openOrders: 100,
};
const stock = { size, nextCart: () => 1, useOpenOrder() {}, nextBatch: () => 1 };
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
    { ...stock, nextCart: () => ++carts },
    randomOf('a'),
  );
  const [first, second] = [checkouts.next().value, checkouts.next().value];
  assert.equal(first?.request.path, '/checkout/1001');
  assert.equal(first?.request.token, 'session-000000000000000000000001');
  assert.equal(second?.request.path, '/checkout/1002');
});

test('the shares are percentages, and two requests are only measured alone', () => {
  assert.equal(
    REQUESTS.reduce((sum, { share }) => sum + share, 0),
    100,
  );
  assert.deepEqual(
    REQUESTS.filter(({ share }) => share === 0).map(({ name }) => name),
    ['all orders', 'order by tracking number'],
  );
});

test('requests ask only for what the shop has', () => {
  for (const random of [() => 0, () => 1 - 2 ** -32]) {
    const paths = Object.fromEntries(
      REQUESTS.map(({ name, next }) => [name, next(stock, random).path]),
    );
    const idIn = (name: string) => Number(paths[name]?.match(/\d+$/)?.[0]);
    const between = (name: string, from: number, to: number) =>
      assert.ok(idIn(name) >= from && idIn(name) <= to, `${name}: ${paths[name]}`);
    between('product page', 301, 300 + size.products);
    between('category', 1, 3);
    between('add to cart', 301, 300 + size.products);
    between('customers with their latest orders', 1, size.customers - 50);
    between('customers with what they spent', 1, size.customers - 50);
    between('all orders', 21, ordersIn(size) + 1);
    between('order by tracking number', 1, ordersIn(size) - size.openOrders);
  }
});

test('one product in ten that is added is already in the cart, from the first request to the last', () => {
  const adding = REQUESTS.filter(({ name }) => name === 'add to cart');
  const all = [...trafficOf(adding, { perSecond: 100 }, 200, stock, randomOf('a'))];
  const shareOf = (some: typeof all) =>
    some.filter(({ request: { path, token = '' } }) => {
      const session = Number(token.replace('session-', ''));
      return path === `/cart/${productInOpenCart(size, session, 1)}`;
    }).length / some.length;
  const half = all.length / 2;
  for (const some of [all.slice(0, half), all.slice(half)]) {
    assert.ok(Math.abs(shareOf(some) - 0.1) < 0.02, `${shareOf(some)}`);
  }
});
