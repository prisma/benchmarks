import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recordsInAnswer, recordsInRows } from './records.ts';

const INT = 23;
const TEXT = 25;
const JSON_TEXT = 114;
const TABLES = new Map([
  [1, 'Customer'],
  [2, 'Order'],
  [3, '_prisma_migrations'],
]);

const number = (value: number, bytes: 2 | 4) => {
  const buffer = Buffer.alloc(bytes);
  buffer.writeIntBE(value, 0, bytes);
  return buffer;
};
const HEADER = Buffer.alloc(5);

type Column = readonly [name: string, table: number, type?: number, format?: number];

/** Counts the records in these rows, after encoding them as PostgreSQL's protocol does. */
const counted = (columns: readonly Column[], ...rows: (string | null)[][]) =>
  countedFor('select', columns, ...rows);

const countedFor = (sql: string, columns: readonly Column[], ...rows: (string | null)[][]) =>
  recordsInRows(
    {
      sql,
      rowDescription: Buffer.concat([
        ...[HEADER, number(columns.length, 2)],
        ...columns.flatMap(([name, table, type = INT, format = 0]) => [
          ...[Buffer.from(`${name}\0`), number(table, 4), number(0, 2), number(type, 4)],
          ...[number(0, 2), number(0, 4), number(format, 2)],
        ]),
      ]),
      rowMessages: rows.map((row) =>
        Buffer.concat([
          ...[HEADER, number(row.length, 2)],
          ...row.flatMap((value) =>
            value === null
              ? [number(-1, 4)]
              : [number(Buffer.byteLength(value), 4), Buffer.from(value)],
          ),
        ]),
      ),
    },
    TABLES,
  );

test('the columns of a table in a row are one record, whether one column or all', () => {
  assert.deepEqual(counted([['id', 1]], ['1'], ['2']), { Customer: 2 });
  const joined = counted(
    [
      ['id', 1],
      ['name', 1, TEXT],
      ['id', 2],
    ],
    ['1', 'Ada', '7'],
  );
  assert.deepEqual(joined, { Customer: 1, Order: 1 });
  assert.deepEqual(counted([['id', 1]]), {});
});

test('a count, a sum and a group are no records, but a sum beside a record leaves it one', () => {
  assert.deepEqual(counted([['count', 0]], ['5']), {});
  assert.deepEqual(
    countedFor(
      'select "customerId", count(*) _count from "Order" where id in (1, 2) GROUP BY "customerId"',
      [
        ['customerId', 2],
        ['_count', 0],
      ],
      ['1', '5'],
    ),
    {},
  );
  assert.deepEqual(
    counted(
      [
        ['id', 2],
        ['total', 0],
      ],
      ['1', '5'],
    ),
    { Order: 1 },
  );
});

test('related records in JSON count by the name of their relation, at every depth', () => {
  const orders = JSON.stringify([
    {
      id: 1,
      items: [
        { id: 1, product: { name: 'a' } },
        { id: 2, product: null },
      ],
    },
    { id: 2, items: [] },
  ]);
  assert.deepEqual(
    counted(
      [
        ['id', 1],
        ['orders', 0, JSON_TEXT],
      ],
      ['1', orders],
      ['2', null],
    ),
    {
      ...{ Customer: 2, Order: 2, OrderItem: 2, Product: 1 },
    },
  );
  const spent = JSON.stringify({ count: 2, cents: null });
  assert.deepEqual(
    counted(
      [
        ['id', 1],
        ['orders', 0, JSON_TEXT],
      ],
      ['1', spent],
    ),
    { Customer: 1 },
  );
  // The category page of `pg` has no record around its products.
  assert.deepEqual(counted([['products', 0, JSON_TEXT]], ['[{"id": 1}, {"id": 2}]']), {
    Product: 2,
  });
});

test('what nobody can explain is refused, and not left out', () => {
  const json = (value: unknown) => ['1', JSON.stringify(value)];
  const withOrders: Column[] = [
    ['id', 1],
    ['orders', 0, JSON_TEXT],
  ];
  for (const [what, count, message] of [
    ['a field without its table', () => counted([['quantity', 0]], ['5']), /comes from no table/],
    ['a text without a table', () => counted([['x', 0, TEXT]], ['5']), /comes from no table/],
    ['an unknown table', () => counted([['id', 3]], ['1']), /is no model/],
    [
      'a table joined with itself',
      () =>
        counted(
          [
            ['id', 1],
            ['id', 1],
          ],
          ['1', '2'],
        ),
      /twice/,
    ],
    [
      'a join without a match',
      () =>
        counted(
          [
            ['id', 1],
            ['id', 2],
          ],
          ['1', null],
        ),
      /only nulls/,
    ],
    [
      'an unknown relation',
      () =>
        counted(
          [
            ['id', 1],
            ['x', 0, JSON_TEXT],
          ],
          json([]),
        ),
      /nobody knows/,
    ],
    [
      'a computed column beside a record without its key',
      () =>
        countedFor(
          'select "totalCents", (select count(*) from (select 1 group by 1) g) n from "Order"',
          [
            ['totalCents', 2],
            ['n', 0],
          ],
          ['1', '5'],
        ),
      /without its key/,
    ],
    [
      'a list of unknown objects',
      () => counted(withOrders, json([{ price_cents: 5 }])),
      /should hold/,
    ],
    ['a list of ids', () => counted(withOrders, json([1, 2])), /should hold a Order/],
    ['an empty object', () => counted(withOrders, json([{}])), /should hold a Order/],
    ['another model', () => counted(withOrders, json([{ id: 1, stars: 5 }])), /should hold/],
    ['binary JSON', () => counted([['products', 0, 3802, 1]], ['x']), /binary/],
    [
      'no description',
      () => recordsInRows({ sql: '', rowMessages: [HEADER] }, TABLES),
      /without saying/,
    ],
  ] as const) {
    assert.throws(count, message, what);
  }
});

test('the records in an answer are counted in the same way', () => {
  const pictures = [{ url: '' }, { url: '' }];
  assert.deepEqual(recordsInAnswer('product page', { id: 1, pictures }), {
    ...{ Product: 1, Picture: 2 },
  });
  assert.deepEqual(recordsInAnswer('category', { products: [{ id: 1, pictures }], total: 9 }), {
    ...{ Product: 1, Picture: 2 },
  });
  assert.throws(() => recordsInAnswer('category', { things: [] }), /"things" holds JSON/);
});
