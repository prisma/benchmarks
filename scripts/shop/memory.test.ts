import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inUseAfterCollections } from './memory.ts';
import { memoryAtQuarter } from './tables.ts';

test('what was in use after a full garbage collection, and not after a small one', () => {
  const text = `38211
[7:0x1]   113 ms: Scavenge 12.3 (38.2) -> 11.9 (39.2) MB, pooled: 0.0 MB, 0.70 / 0.00 ms  (average mu = 1.000) task;
[7:0x1]  6113 ms: Mark-Compact 52.3 (80.2) -> 31.9 (81.2) MB, pooled: 1.0 MB, 9.70 / 0.00 ms  (average mu = 0.9) finalize;
[7:0x1]  9113 ms: Mark-Compact (reduce) 40.0 (80.2) -> 30 (62.2) MB, pooled: 0.0 MB, 9.70 / 0.00 ms  (+ 20.1 ms in 200 steps since start of marking)
`;
  assert.deepEqual(inUseAfterCollections(text), [31.9, 30]);
});

test('the memory at the end of a quarter is the median of its second half', () => {
  // 1 MB more each second, and one moment before a collection.
  const over = Array.from({ length: 80 }, (_, i) => ({
    second: i + 1,
    mb: i === 78 ? 900 : i + 1,
  }));
  assert.equal(memoryAtQuarter(over, 2, 80), 36);
  assert.equal(memoryAtQuarter(over, 4, 80), 75.5);
  assert.equal(memoryAtQuarter([], 4, 80), undefined);
});
