import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requireWalDelay } from './wal-delay.ts';

/** What the check says if the medians of its tries are these, and how many it needed. */
async function checked(...medians: number[]) {
  let tries = 0;
  const result = await requireWalDelay(
    'the-library.so',
    async () => medians[tries++] ?? Number.NaN,
    0,
  ).catch((error: Error) => error.message);
  return { result, tries };
}

test('a run begins if a small commit takes as long as it should', async () => {
  assert.deepEqual(await checked(1.15), { result: 1.15, tries: 1 });
});

test('a run without the library stops at once, and says what to do', async () => {
  const { result, tries } = await checked(0.04, 1.15);
  assert.equal(tries, 1);
  assert.match(String(result), /to 1 ms.*took only 0\.04 ms.*the-library\.so.*README\.md/);
});

test('a disturbance of the machine only costs another try, and a log that stays too slow stops the run', async () => {
  assert.deepEqual(await checked(5, 2.5, 1.2), { result: 1.2, tries: 3 });
  const { result, tries } = await checked(5, 2.5, 2.1);
  assert.equal(tries, 3);
  assert.match(String(result), /took 5\.00, 2\.50, 2\.10 ms in 3 tries.*at most 2 ms/);
});

test('there is a pause between two tries, so that a busy machine can come to rest', async () => {
  const medians = [5, 1.2];
  const start = performance.now();
  await requireWalDelay('', async () => medians.shift() ?? Number.NaN, 0.2);
  assert.ok(performance.now() - start > 190);
});
