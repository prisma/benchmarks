import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pausesOf } from './pauses.ts';

/** A request of each kind every 10 ms. Kind 0 takes 1 ms and kind 1 takes 50, unless the server stands still. */
function samplesWith(stops: [fromMs: number, toMs: number][]) {
  const samples = { kind: [] as number[], due: [] as number[], end: [] as number[] };
  for (let due = 0; due < 10_000; due += 10) {
    for (const [kind, takes] of [1, 50].entries()) {
      const stop = stops.find(([from, to]) => due >= from && due < to);
      samples.kind.push(kind);
      samples.due.push(due * 1000);
      samples.end.push(((stop?.[1] ?? due) + takes) * 1000);
    }
  }
  return samples;
}

test('a slow request is no pause, because it is compared with its own median', () => {
  assert.deepEqual(pausesOf(samplesWith([])), []);
});

test('two stops are two pauses, with their start, their length and the answers they delayed', () => {
  // The requests that were due in the last 30 ms of a stop are delayed by no more than that.
  assert.deepEqual(
    pausesOf(
      samplesWith([
        [2000, 2100],
        [5000, 5300],
      ]),
    ),
    [
      { startMs: 2000, lengthMs: 150, delayedAnswers: 14 },
      { startMs: 5000, lengthMs: 350, delayedAnswers: 54 },
    ],
  );
});

test('a stop that delays nothing by more than 30 ms is no pause', () => {
  assert.deepEqual(pausesOf(samplesWith([[2000, 2030]])), []);
});
