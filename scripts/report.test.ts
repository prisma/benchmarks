import assert from 'node:assert/strict';
import { test } from 'node:test';
import { costOf, quantile, type Result, reportOf, sharesOf, systemNote } from './report.ts';
import { ALL_REQUESTS } from './requests.ts';

const rounds = (...values: Record<string, number>[]) => values.map((round) => ({ loop: round }));

test('the share is the median of the ratios of each round, not the ratio of the medians', () => {
  const each = rounds({ a: 10, pg: 10 }, { a: 90, pg: 30 }, { a: 40, pg: 80 });
  assert.equal(costOf(each, 'a', ['pg']).requests['loop'], 1);
});

test('a quantile between two values lies between them', () => {
  assert.equal(quantile([4, 1, 3, 2], 0.5), 2.5);
  assert.equal(quantile([1, 2, 3, 4, 5], 0.25), 2);
});

test('the base is the mean of a build and its copy in each round', () => {
  const each = rounds({ a: 210, b: 100, copy: 110 }, { a: 95, b: 200, copy: 180 });
  assert.deepEqual(sharesOf(each, 'loop', 'a', ['b', 'copy']), [2, 0.5]);
});

test('over all requests, twice the time on one and half on another cancel out', () => {
  const each = [{ export: { a: 2000, pg: 1000 }, customer: { a: 5, pg: 10 } }];
  assert.equal(costOf(each, 'a', ['pg']).overall, 1);
});

const result = (requests: string[]): Result => {
  const names = ['pg', 'prisma7', '8.0.1', '8.0.1 (copy)'];
  const times = Object.fromEntries(names.map((name, i) => [name, [100, 200, 300, 320][i] ?? 0]));
  const round = Object.fromEntries(requests.map((request) => [request, times]));
  return {
    date: '2026-12-26T10:00:00.000Z',
    about: { Node: 'v24.22.3' },
    clients: names.map((name) => ({ name, version: '1.0.0' })),
    packages: {},
    rounds: [round, round],
  };
};
const linesOf = (report: string, name: string) =>
  report.split('\n').flatMap((line) => {
    const [, first = '', ...cells] = line.split('|').map((cell) => cell.trim());
    return first === name ? [cells.slice(0, -1).join(' ')] : [];
  });

test('the report has the time of each request, its shares, and the shares of all ten', () => {
  const report = reportOf(result(ALL_REQUESTS));
  assert.match(report, /^- Node: v24\.22\.3\n/);
  assert.deepEqual(linesOf(report, 'loop'), [
    '100 200 300 320',
    '100% 200% 300% 320%',
    '50% 100% 150% 160%',
    '32% (32–32) 65% (65–65) 97% (97–97) 103% (103–103)',
  ]);
  assert.deepEqual(linesOf(report, 'all ten'), [
    '100% 200% 300% 320%',
    '50% 100% 150% 160%',
    '32% 65% 97% 103%',
  ]);
});

test('a run of some requests has no row for all ten', () => {
  assert.doesNotMatch(reportOf(result(['loop', 'customer'])), /all ten/);
});

test('a system on which the numbers are not proven is named, and Linux is not', () => {
  assert.equal(systemNote('linux'), undefined);
  assert.match(systemNote('darwin') ?? '', /only on Linux/);
});
