import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allTimes, exampleResult } from './example.ts';
import { firstState, judge, needsSecondRun, type State } from './judge.ts';

const again = (factors: Record<string, number>, version = '8.1.0-dev.2') =>
  exampleResult(factors, { others: [], candidate: version, version });

const start = firstState(exampleResult());
const night = (
  state: State,
  first: Record<string, number>,
  second?: Record<string, number>,
  { accepted = false, version = '8.1.0-dev.2' } = {},
) => judge(state, exampleResult(first, { version }), second && again(second, version), accepted);
const slow = night(start, allTimes(1.05), allTimes(1.05));

test('a second run is needed for what looks slower or faster, and for nothing else', () => {
  assert.equal(needsSecondRun(exampleResult()), false);
  assert.equal(needsSecondRun(exampleResult(allTimes(1.02))), false);
  assert.equal(needsSecondRun(exampleResult({ loop: 1.09 })), false);
  assert.equal(needsSecondRun(exampleResult(allTimes(1.04))), true);
  assert.equal(needsSecondRun(exampleResult({ loop: 1.12 })), true);
  assert.equal(needsSecondRun(exampleResult(allTimes(0.96))), true);
});

test('slower counts only when the second run finds the same', () => {
  assert.equal(slow.verdict, 'slower');
  assert.equal(slow.state.slowdown?.version, '8.1.0-dev.2');
  assert.equal(night(start, allTimes(1.05), allTimes(1.02)).verdict, 'unsure');
  assert.equal(night(start, allTimes(1.05)).verdict, 'unsure');
  assert.equal(night(start, { loop: 1.2 }, { order: 1.2 }).verdict, 'unsure');
  assert.equal(night(start, { loop: 1.2 }, { loop: 1.2 }).verdict, 'slower');
});

test('a second run of other versions is refused', () => {
  const other = again(allTimes(1.05), '8.1.0-dev.9');
  assert.throws(() => judge(start, exampleResult(allTimes(1.05)), other, false), /other versions/);
});

test('a slow drift is found, because the reference stays', () => {
  let state = start;
  for (const factor of [1.01, 1.02, 1.029]) {
    const { state: next, verdict } = night(state, allTimes(factor));
    assert.equal(verdict, 'same');
    assert.equal(next.reference.version, '8.0.1');
    state = next;
  }
  assert.equal(night(state, allTimes(1.04), allTimes(1.04)).verdict, 'slower');
});

test('a confirmed faster build becomes the reference', () => {
  const { verdict, state } = night(start, allTimes(0.9), allTimes(0.9));
  assert.equal(verdict, 'faster');
  assert.equal(state.reference.version, '8.1.0-dev.2');
  assert.equal(night(start, allTimes(0.9), allTimes(0.99)).state.reference.version, '8.0.1');
});

test('a faster build with one slower request does not become the reference', () => {
  const mixed = { ...allTimes(0.9), loop: 1.08 };
  assert.equal(night(start, mixed, mixed).state.reference.version, '8.0.1');
});

test('a slowdown ends when the cost is clearly back, and not at the limit', () => {
  const atTheLimit = night(slow.state, allTimes(1.025));
  assert.equal(atTheLimit.verdict, 'unsure');
  assert.ok(atTheLimit.state.slowdown);
  const repaired = night(slow.state, allTimes(1));
  assert.equal(repaired.verdict, 'repaired');
  assert.equal(repaired.state.slowdown, undefined);
  assert.equal(repaired.state.reference.version, '8.0.1');
});

test('accepting takes the version that was reported, not a newer and slower one', () => {
  const { verdict, state } = night(slow.state, allTimes(1.2), allTimes(1.2), {
    accepted: true,
    version: '8.1.0-dev.3',
  });
  assert.equal(verdict, 'accepted');
  assert.equal(state.reference.version, '8.1.0-dev.2');
  assert.equal(state.slowdown, undefined);
});

test('a slowdown keeps its first night, and names the last version before it', () => {
  const fine = night(start, {}, undefined, { version: '8.1.0-dev.1' });
  const first = night(fine.state, allTimes(1.05), allTimes(1.05));
  const second = night(first.state, allTimes(1.06), allTimes(1.06), { version: '8.1.0-dev.3' });
  const { slowdown } = second.state;
  assert.equal(slowdown?.version, '8.1.0-dev.3');
  assert.equal(slowdown?.first.version, '8.1.0-dev.2');
  assert.equal(slowdown?.before.version, '8.1.0-dev.1');
});
