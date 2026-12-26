import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allTimes, exampleResult } from './example.ts';
import { type Night, page } from './page.ts';

const quiet: Night = { first: exampleResult({}, { date: '2026-12-25' }), verdict: 'same' };
const slow: Night = {
  first: exampleResult(allTimes(1.05)),
  second: exampleResult(allTimes(1.06), { others: [], candidate: '8.1.0-dev.2' }),
  verdict: 'slower',
};

test('the page shows the last night whole, and every night in one line, newest first', () => {
  const text = page([quiet, slow]);
  assert.match(text, /\| all ten +\| +105\.0% \| +106\.0% \| +210% \| +420% \|/);
  const nights = text.split('\n').filter((line) => /^\| 2026-/.test(line));
  assert.deepEqual(
    nights.map((line) => line.slice(2, 12)),
    ['2026-12-26', '2026-12-25'],
  );
  assert.match(nights[0] ?? '', /slower/);
});

test('each night names its processor, on which the shares depend', () => {
  const [line = ''] = page([quiet])
    .split('\n')
    .filter((each) => /^\| 2026-/.test(each));
  assert.match(line, /AMD EPYC 7763/);
});

test('a night without a second run has no column for it', () => {
  assert.match(page([quiet]), /\| all ten +\| +100\.0% \| +200% \| +400% \|/);
});

test('the page says when dev is behind main', () => {
  const behind = { commits: 3, since: '2026-12-20T10:00:00Z' };
  assert.match(page([{ ...quiet, behind }]), /3 commits .* 2026-12-20/);
  assert.doesNotMatch(page([quiet]), /behind/);
});
