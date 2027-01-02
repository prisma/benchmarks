import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { root } from '../builds.ts';
import {
  askerOf,
  problemsOf,
  requireNoneUnexpected,
  serverInOtherWays,
  withoutNewValues,
} from './answers.ts';
import { type Client, type ShopServer, startShop, ToolFailed, youngShopOf } from './clients.ts';
import { pathInWay } from './traffic.ts';

const order = {
  id: 7,
  customerId: 1,
  totalCents: 300,
  placedAt: new Date().toISOString(),
  items: [[1, 3, 100]],
};
const { items: _, ...answer } = order;

test('an order is compared without its id and time if the answer is the stored order', () => {
  assert.deepEqual(withoutNewValues(order, answer), { customerId: 1, totalCents: 300 });
  assert.deepEqual(withoutNewValues(order), withoutNewValues({ ...order, id: 8 }));
});

test('an answer with another id, time or total than the stored order keeps them', () => {
  for (const wrong of [
    { ...answer, id: 8 },
    { ...answer, id: '7' },
    { ...answer, placedAt: new Date(0).toISOString() },
    { ...answer, totalCents: 301 },
  ]) {
    assert.deepEqual(withoutNewValues(order, wrong), wrong);
  }
});

test('an order that was not placed now keeps its time', () => {
  const placedAt = new Date(Date.now() - 3_600_000).toISOString();
  assert.deepEqual(withoutNewValues({ ...order, placedAt }, { ...answer, placedAt }), {
    ...answer,
    placedAt,
  });
});

test('a problem names the question, and shows both answers', () => {
  const [problem, ...others] = problemsOf({ a: 1, b: { x: 1 } }, { a: 1, b: { x: 2 } });
  assert.equal(problem?.answerName, 'b');
  assert.match(problem?.details ?? '', /^b\n {4}expected: \{"x":1\}\n {4}answered: \{"x":2\}$/);
  assert.deepEqual(others, []);
});

test('a wrong status and a missing answer are problems of their question, and an error of ours is not', async () => {
  const askWith = (ask: ShopServer['ask']) => askerOf({ ask });
  const answerOf = async (ask: ShopServer['ask']) =>
    (await askWith(ask)([200], 'GET', '/products/1')).body;

  const answers = {
    right: await answerOf(async () => ({ status: 200, body: 1 })),
    refused: await answerOf(async () => ({ status: 500, body: 'no such column' })),
    silent: await answerOf(() => Promise.reject(new ToolFailed('It did not answer'))),
  };
  const problems = problemsOf({ right: 1, refused: 1, silent: 1 }, answers);
  assert.deepEqual(
    problems.map(({ answerName, reason }) => [answerName, reason]),
    [
      ['refused', 'wrong answers'],
      ['silent', 'the tool failed'],
    ],
  );
  assert.match(problems[0]?.details ?? '', /status 500 instead of 200: "no such column"/);
  assert.throws(() => requireNoneUnexpected(answers), /refused: status 500/);
  await assert.rejects(
    answerOf(() => Promise.reject(new Error('Ours'))),
    /Ours/,
  );
});

const client: Client = {
  name: 'pg',
  tool: { name: 'pg', version: '1', packages: [] },
  way: { role: 'main', code: '' },
  runtime: 'Node',
  otherWays: {
    category: { role: 'faster option', option: 'links counted', code: '' },
    'next order to pack': { role: 'faster option', option: 'one statement', code: '' },
  },
  command: [process.execPath, join(root, 'scripts/shop/planted-ways-app.ts')],
};

test('a request is asked in its other way in both shops, and a question of no request is refused', async () => {
  const asked: string[] = [];
  const server: ShopServer = {
    ...{ client, url: '', pid: 0, howItEnded: async () => new ToolFailed(''), stop() {} },
    async ask(method, path) {
      asked.push(`${method} ${path}`);
      return { status: 200, body: null };
    },
  };
  for (const shop of [server, youngShopOf(server)]) {
    const other = serverInOtherWays(shop);
    await other?.ask('GET', '/categories/1?page=2');
    await other?.ask('POST', '/packing');
    await other?.ask('GET', '/products/1');
  }
  assert.deepEqual(asked, [
    'GET /categories/1?page=2&way=links-counted',
    'POST /packing?way=one-statement',
    'GET /products/1',
    'GET /young/categories/1?page=2&way=links-counted',
    'POST /young/packing?way=one-statement',
    'GET /young/products/1',
  ]);
  const wrongWayRound = serverInOtherWays(server);
  assert(wrongWayRound);
  assert.throws(
    () => youngShopOf(wrongWayRound).ask('GET', '/categories/1'),
    /belongs to no request/,
  );
  const otherWays = { categories: { role: 'faster option', code: '' } } as const;
  assert.throws(
    () => serverInOtherWays({ ...server, client: { ...client, otherWays } }),
    /no request/,
  );
  assert.throws(() => pathInWay('/packing', { role: 'main', code: '' }), /has no name/);
});

test('a server never answers in the usual way when it is asked for another', async () => {
  const nowhere = 'postgres://nobody@127.0.0.1:1/none';
  const shop = await startShop(client, nowhere, { youngDatabaseUrl: nowhere });
  try {
    for (const one of [shop, youngShopOf(shop)]) {
      for (const [path, status, body] of [
        ['/products/1?way=unknown', 404, /no way named "unknown"/],
        ['/products/1?way=', 404, /no way named ""/],
        ['/products/1?way=links-counted', 500, /product is not a function/],
      ] as const) {
        const reply = await one.ask('GET', path);
        assert.equal(reply.status, status);
        assert.match(String(reply.body), body);
      }
    }
  } finally {
    shop.stop();
  }
});
