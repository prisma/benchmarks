import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { inUseAfterCollections, memoryStepsOf, withoutPart } from './memory.ts';
import { clients, plan } from './nights/example.ts';
import { memoryAtQuarter } from './tables.ts';
import { highestMemoryOf, isRunning, memoryOf } from './usage.ts';

test('a process that has just ended has no memory, and not a wrong number', async () => {
  // Nobody asks how the inner one ended, so Linux goes on listing it.
  const parent = spawn('sh', ['-c', 'sleep 0 & echo $!; exec sleep 30']);
  try {
    const pid = Number(String((await once(parent.stdout, 'data'))[0]));
    for (let tries = 0; memoryOf(pid) !== undefined && tries < 100; tries++) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.ok(isRunning(pid));
    assert.equal(memoryOf(pid), undefined);
    assert.equal(highestMemoryOf(pid), undefined);
    assert.ok((memoryOf(process.pid) ?? 0) > 10);
  } finally {
    parent.kill();
  }
  assert.equal(memoryOf(2 ** 30), undefined);
});

test('if the hour fails in its second step, the finished figures of the first stay', () => {
  const setting = { clients, plan, database: { version: 'PostgreSQL 18.7' } } as unknown;
  const missingAfter = (finished: Parameters<typeof withoutPart>[3]) =>
    withoutPart(
      setting as Parameters<typeof withoutPart>[0],
      () => memoryStepsOf(plan),
      new Error('planted'),
      finished,
    );
  const all = missingAfter([]);
  const isFirst = ({ load }: (typeof all)[number]) => 'perSecond' in load && load.perSecond === 10;
  const rest = missingAfter(all.filter(isFirst));
  assert.ok(all.some(isFirst) && rest.length > 0);
  assert.deepEqual(
    rest,
    all.filter((each) => !isFirst(each)),
  );
});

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
