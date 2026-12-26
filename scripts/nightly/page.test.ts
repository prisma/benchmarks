import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allTimes, exampleResult } from './example.ts';
import { FORMAT, type Night, page } from './page.ts';

const quiet: Night = {
  format: FORMAT,
  first: exampleResult({}, { date: '2026-12-25' }),
  verdict: 'same',
};
const slow: Night = {
  format: FORMAT,
  first: exampleResult(allTimes(1.05)),
  second: exampleResult(allTimes(1.06), { others: [], candidate: '8.1.0-dev.2' }),
  verdict: 'slower',
};
const linesOf = (text: string, start: string) =>
  text
    .split('\n')
    .filter((line) => line.startsWith(`| ${start}`))
    .map((line) => line.split('|').map((cell) => cell.trim()));

test('the last night is shown whole: both runs, the noise, and every other client', () => {
  const [line] = linesOf(page([quiet, slow], ''), 'all ten');
  assert.deepEqual(line?.slice(2, -1), ['105.0%', '106.0%', '100.0%', '105%', '210%', '420%']);
});

test('a night without a second run has no column for it', () => {
  const [line] = linesOf(page([quiet], ''), 'all ten');
  assert.deepEqual(line?.slice(2, -1), ['100.0%', '100.0%', '100%', '200%', '400%']);
});

test('every night has one line, newest first, with the processor on which the shares depend', () => {
  const lines = linesOf(page([quiet, slow], ''), '2026-');
  assert.deepEqual(
    lines.map(([, date]) => date),
    ['2026-12-26', '2026-12-25'],
  );
  assert.match(lines[0]?.join() ?? '', /slower.*AMD EPYC 7763/);
});

test('the last release is shown with its version, also when it is not the reference', () => {
  const first = exampleResult(allTimes(1.05), { reference: '8.1.0-dev.1' });
  const text = page([{ ...quiet, first }], '');
  assert.match(text, /`dev` \/ last release, 8\.0\.1/);
  const [line] = linesOf(text, '2026-');
  assert.equal(line?.[3], '8.1.0-dev.1');
  assert.equal(line?.[5], '105% of 8.0.1');
});

test('the page says who is assigned, and that nobody is', () => {
  assert.match(page([quiet], ''), /Nobody is assigned/);
  assert.match(page([quiet], 'somebody'), /assigned to somebody/);
});

test('the page says when dev is behind main', () => {
  const behind = { commits: 3, since: '2026-12-20T10:00:00Z' };
  assert.match(page([{ ...quiet, behind }], ''), /3 commits .* 2026-12-20/);
  assert.doesNotMatch(page([quiet], ''), /behind/);
});
