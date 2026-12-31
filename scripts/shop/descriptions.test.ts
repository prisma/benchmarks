import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeDifferences, type Issue, withoutKnownPrisma7Differences } from './descriptions.ts';

const path = (name: string) => ['database', 'public', 'Order', `index:${name}`];
const inContract = (columns: string[]): Issue => ({
  path: path('Order_placedAt_idx_ee0099b2'),
  expected: {
    ...{ nodeKind: 'sql-index', name: 'Order_placedAt_idx_ee0099b2', prefix: 'Order_placedAt_idx' },
    ...{ columns },
  },
});
const inDatabase = (columns: string[]): Issue => ({
  path: path('Order_placedAt_idx'),
  actual: { ...{ columns, nodeKind: 'sql-index', name: 'Order_placedAt_idx' } },
});

test('an index whose name differs only in the hash is the same', () => {
  assert.deepEqual(describeDifferences([inContract(['placedAt']), inDatabase(['placedAt'])]), []);
});

test('an index of other columns is not, nor is one that only one side has', () => {
  const missing = 'not in the database: Order, sql-index Order_placedAt_idx';
  const extra = 'only in the database: Order, sql-index Order_placedAt_idx';
  assert.deepEqual(describeDifferences([inContract(['placedAt']), inDatabase(['id'])]), [
    missing,
    extra,
  ]);
  assert.deepEqual(describeDifferences([inContract(['placedAt'])]), [missing]);
  assert.deepEqual(describeDifferences([inDatabase(['placedAt'])]), [extra]);
});

test('what is different on both sides is shown with both values', () => {
  const { path, expected } = inContract(['placedAt']);
  const [line] = describeDifferences([{ path, expected, actual: inDatabase(['id']).actual }]);
  assert.match(line ?? '', /^different: Order, .*The schema has .*placedAt.* the database .*"id"/);
});

test('a unique index of Prisma 7 is a unique constraint, if the columns are the same', () => {
  const part = { name: 'Order_number_key', columns: ['number'] };
  const index: Issue = {
    path: path('Order_number_key'),
    expected: { ...part, nodeKind: 'sql-index', unique: true },
  };
  const constraint = (columns: string[]): Issue => ({
    path: ['database', 'public', 'Order', `unique:${columns}`],
    actual: { ...{ ...part, columns, nodeKind: 'sql-unique' } },
  });
  const compare = (...issues: Issue[]) =>
    describeDifferences(withoutKnownPrisma7Differences(issues));
  assert.deepEqual(compare(index, constraint(['number'])), []);
  assert.equal(compare(index, constraint(['id'])).length, 2);
});
