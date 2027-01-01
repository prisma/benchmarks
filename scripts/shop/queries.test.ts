import assert from 'node:assert/strict';
import { test } from 'node:test';
import { longestChainOf, rowsLookedAtIn } from './query-log.ts';

const sent = (...times: [sentAt: number, answeredAt: number][]) =>
  times.map(([sentAt, answeredAt]) => ({ sql: '', rowsReturned: 0, sentAt, answeredAt }));

test('the longest chain counts only statements that were sent after the answer before them', () => {
  assert.equal(longestChainOf([]), 0);
  assert.equal(longestChainOf(sent([0, 20], [1, 21], [2, 22])), 1);
  assert.equal(longestChainOf(sent([0, 20], [20, 40], [41, 61])), 3);
  // One, then two side by side, then one that waits for the slower of them.
  assert.equal(longestChainOf(sent([0, 20], [21, 41], [21, 60], [61, 81])), 3);
  // Two chains side by side.
  assert.equal(longestChainOf(sent([0, 20], [1, 50], [21, 41], [42, 62])), 3);
});

test('the rows looked at are those that scans read, also the ones that a filter removed, in each loop', () => {
  const plan = {
    'Node Type': 'Nested Loop',
    ...{ 'Actual Rows': 20, 'Actual Loops': 1 },
    Plans: [
      {
        ...{ 'Node Type': 'Seq Scan', 'Actual Rows': 20, 'Actual Loops': 1 },
        'Rows Removed by Filter': 980,
      },
      { 'Node Type': 'Index Scan', 'Actual Rows': 2.5, 'Actual Loops': 20 },
      {
        ...{ 'Node Type': 'Bitmap Heap Scan', 'Actual Rows': 5, 'Actual Loops': 1 },
        // The heap scan reads the rows that this finds.
        Plans: [{ 'Node Type': 'Bitmap Index Scan', 'Actual Rows': 5, 'Actual Loops': 1 }],
      },
      // Reads again what another scan has read.
      { 'Node Type': 'CTE Scan', 'Actual Rows': 20, 'Actual Loops': 1 },
    ],
  };
  assert.equal(rowsLookedAtIn(plan), 1000 + 50 + 5);
});
