import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { root } from '../builds.ts';
import { allTimes, exampleResult } from './example.ts';
import { firstState, judge, NOISE, needsSecondRun, type State } from './judge.ts';
import { costOfCopy } from './result.ts';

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

test('the noise that we name is that of the reference runs', () => {
  const folder = join(root, 'reference-runs');
  const costs = readdirSync(folder).map((file) =>
    costOfCopy(JSON.parse(readFileSync(join(folder, file), 'utf8'))),
  );
  const most = (shares: number[]) =>
    `${(100 * Math.max(...shares.map((share) => Math.max(share, 1 / share) - 1))).toFixed(1)}%`;
  assert.deepEqual(NOISE, {
    overall: most(costs.map(({ overall }) => overall)),
    request: most(costs.flatMap(({ requests }) => Object.values(requests))),
  });
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  assert.ok(
    readme.includes(
      `differed by up to ${NOISE.request} on one request, and by up to ${NOISE.overall} over all ten`,
    ),
  );
});

test('a second run is needed for what looks slower or faster, and for nothing else', () => {
  assert.equal(needsSecondRun(exampleResult(), false), false);
  assert.equal(needsSecondRun(exampleResult(allTimes(1.02)), false), false);
  assert.equal(needsSecondRun(exampleResult({ loop: 1.09 }), false), false);
  assert.equal(needsSecondRun(exampleResult(allTimes(1.04)), false), true);
  assert.equal(needsSecondRun(exampleResult({ loop: 1.12 }), false), true);
  assert.equal(needsSecondRun(exampleResult(allTimes(0.96)), false), true);
});

test('slower counts only when the second run finds the same', () => {
  assert.equal(slow.verdict, 'slower');
  assert.equal(slow.state.slowdown?.now.version, '8.1.0-dev.2');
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

test('a gain on one request is protected, too, when both runs find it on the same one', () => {
  const gained = night(start, { loop: 0.85 }, { loop: 0.85 });
  assert.equal(needsSecondRun(exampleResult({ loop: 0.85 }), false), true);
  assert.equal(gained.verdict, 'faster');
  // The gain is lost again: against the new reference, `loop` costs 118%.
  assert.equal(night(gained.state, { loop: 1.18 }, { loop: 1.18 }).verdict, 'slower');
  assert.equal(night(start, { loop: 0.85 }, { order: 0.85 }).verdict, 'unsure');
  assert.equal(night(start, { loop: 0.92 }).verdict, 'same');
});

test('a build that is faster and also costs more somewhere is not the reference', () => {
  const oneSlower = { ...allTimes(0.9), loop: 1.08 };
  assert.equal(needsSecondRun(exampleResult(oneSlower), false), false);
  assert.equal(night(start, oneSlower).verdict, 'mixed');
  assert.equal(night(start, oneSlower).state.reference.version, '8.0.1');
  const slowerInAll = { ...allTimes(1.02), loop: 0.88 };
  assert.equal(night(start, slowerInAll, slowerInAll).state.reference.version, '8.0.1');
});

test('one noisy round decides nothing', () => {
  const noise = [1, 1.6, 1];
  assert.equal(needsSecondRun(exampleResult({}, { noise }), false), false);
  assert.equal(needsSecondRun(exampleResult(allTimes(1.05), { noise: [1, 0.6, 1] }), false), true);
});

test('a build that is the reference itself is the same, whatever was measured', () => {
  const itself = exampleResult(allTimes(1.2), { version: '8.0.1' });
  assert.equal(needsSecondRun(itself, false), false);
  assert.equal(judge(start, itself, undefined, false).verdict, 'same');
});

test('while a slowdown is reported, what is not clearly fine is measured again', () => {
  assert.equal(needsSecondRun(exampleResult(allTimes(1.02)), true), true);
  assert.equal(needsSecondRun(exampleResult(allTimes(1.01)), true), false);
});

test('on a night that confirms nothing, tonight’s version is still the one to accept', () => {
  const options = { version: '8.1.0-dev.5' };
  const { verdict, state } = night(slow.state, allTimes(1.02), allTimes(1.02), options);
  assert.equal(verdict, 'unconfirmed');
  assert.equal(state.slowdown?.now.version, '8.1.0-dev.5');
  const accepted = night(state, allTimes(1.02), undefined, { accepted: true });
  assert.equal(accepted.state.reference.version, '8.1.0-dev.5');
});

test('a second slowdown on top of the first is news, and the first one again is not', () => {
  const again = night(slow.state, allTimes(1.06), allTimes(1.06));
  assert.equal(again.grew, false);
  const more = night(again.state, allTimes(1.09), allTimes(1.09), { version: '8.1.0-dev.4' });
  assert.equal(more.grew, true);
  assert.equal(more.state.slowdown?.told.version, '8.1.0-dev.4');
  assert.equal(night(more.state, allTimes(1.09), allTimes(1.09)).grew, false);
  const loop = { ...allTimes(1.05), loop: 1.2 };
  const other = night(slow.state, loop, loop, { version: '8.1.0-dev.4' });
  assert.equal(other.grew, true);
});

test('the same slowdown is news again after a build that cost less', () => {
  const next = { version: '8.1.0-dev.4' };
  const last = { version: '8.1.0-dev.5' };
  const underTheLimit = night(slow.state, allTimes(1.016), allTimes(1.016), next);
  assert.equal(night(underTheLimit.state, allTimes(1.05), allTimes(1.05), last).grew, true);
  const verySlow = night(start, allTimes(1.12), allTimes(1.12));
  const less = night(verySlow.state, allTimes(1.04), allTimes(1.04), next);
  assert.equal(less.verdict, 'slower');
  assert.equal(less.grew, false);
  assert.equal(night(less.state, allTimes(1.12), allTimes(1.12), last).grew, true);
});

test('one build did not get slower, whatever two nights measured', () => {
  const low = night(slow.state, allTimes(1.016), allTimes(1.016));
  assert.equal(night(low.state, allTimes(1.055), allTimes(1.055)).grew, false);
});

test('a night just under the limit does not hide where the slowdown began', () => {
  const fine = night(start, {}, undefined, { version: '8.1.0-dev.1' });
  const missed = night(fine.state, allTimes(1.029), undefined, { version: '8.1.0-dev.2' });
  const found = night(missed.state, allTimes(1.04), allTimes(1.04), { version: '8.1.0-dev.3' });
  assert.equal(found.state.slowdown?.before.version, '8.1.0-dev.1');
});

test('what is reported as slower is what both runs found', () => {
  const { slower } = night(start, { loop: 1.2, order: 1.12 }, { order: 1.12 });
  assert.deepEqual(slower, { overall: false, requests: ['order'] });
});

test('a slowdown ends when the cost is clearly back, and not at the limit', () => {
  const atTheLimit = night(slow.state, allTimes(1.025));
  assert.equal(atTheLimit.verdict, 'unconfirmed');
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
  assert.equal(slowdown?.now.version, '8.1.0-dev.3');
  assert.equal(slowdown?.first.version, '8.1.0-dev.2');
  assert.equal(slowdown?.before.version, '8.1.0-dev.1');
});
