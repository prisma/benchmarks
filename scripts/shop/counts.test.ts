import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countsOf, quantileOf, sizeOf } from './counts.ts';

test('any percentile that is worked out from the counts is within 1% of the exact one', () => {
  const times = Array.from({ length: 5000 }, (_, i) => 300 + (i * i) / 50);
  const counts = countsOf(times.toReversed());
  assert.equal(sizeOf(counts), 5000);
  for (const q of [0.01, 0.5, 0.95, 0.99, 1]) {
    const exact = (times[Math.ceil(q * times.length) - 1] ?? 0) / 1000;
    const error = Math.abs(quantileOf(counts, q) / exact - 1);
    assert.ok(error < 0.01, `${q}: ${quantileOf(counts, q)} instead of ${exact}`);
  }
});

test('a time of 0 is counted, and nothing has no median', () => {
  assert.deepEqual(countsOf([0, 1]), [[0, 2]]);
  assert.ok(Number.isNaN(quantileOf([], 0.5)));
});
