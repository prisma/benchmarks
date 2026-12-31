import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askerOf, problemsOf, requireNoneUnexpected, withoutNewValues } from './answers.ts';
import { type ShopServer, ToolFailed } from './clients.ts';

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
  const askWith = (ask: ShopServer['ask']) =>
    askerOf({ url: '', pid: 0, stop() {}, howItEnded: async () => '', ask });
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
