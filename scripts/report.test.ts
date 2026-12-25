import assert from 'node:assert/strict';
import { test } from 'node:test';
import { meanOf, quantile, share, shareAndSpread, systemNote } from './report.ts';

test('the share is the median of the ratios of each round, not the ratio of the medians', () => {
  assert.equal(share([10, 90, 40], [10, 30, 80]), '100%');
});

test('a quantile between two values lies between them', () => {
  assert.equal(quantile([4, 1, 3, 2], 0.5), 2.5);
  assert.equal(quantile([1, 2, 3, 4, 5], 0.25), 2);
});

test('the spread is the middle half of the rounds', () => {
  assert.equal(shareAndSpread([90, 92, 94, 96, 200], [100, 100, 100, 100, 100]), '94% (92–96)');
});

test('the base is the mean of a build and its copy in each round', () => {
  assert.deepEqual(meanOf([100, 200], [110, 180]), [105, 190]);
});

test('a system on which the numbers are not proven is named, and Linux on x64 is not', () => {
  assert.equal(systemNote('linux', 'x64'), undefined);
  assert.match(systemNote('linux', 'arm64') ?? '', /only on Linux with an x64/);
  assert.match(systemNote('darwin', 'arm64') ?? '', /only on Linux with an x64/);
});
