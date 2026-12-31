import assert from 'node:assert/strict';
import { test } from 'node:test';
import { problemsOf, withoutNewValues } from './answers.ts';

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
  assert.match(problem ?? '', /^b\n {4}expected: \{"x":1\}\n {4}answered: \{"x":2\}$/);
  assert.deepEqual(others, []);
});
