import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withTypes } from '../apps/server.ts';
import { differences, requireEqual, withoutNewValues } from './check.ts';

const customer = { id: 1, city: null };

test('equal answers have no differences', () => {
  assert.deepEqual(differences({ customer }, { customer: { city: null, id: 1 } }), []);
});

test('a changed value, a missing row and a missing answer are differences', () => {
  const expected = { customer, customers: [customer, customer], edit: customer };
  const actual = { customer: { id: 1, city: '' }, customers: [customer] };
  assert.deepEqual(differences(expected, actual), ['customer', 'customers', 'edit']);
});

const sent = (answer: unknown) => JSON.parse(JSON.stringify(answer, withTypes));

test('a date and the same moment as a string differ, also inside a relation', () => {
  const placedAt = new Date('2026-12-01T10:00:00.100Z');
  const decoded = sent({ account: { orders: [{ placedAt }] } });
  const undecoded = sent({ account: { orders: [{ placedAt: placedAt.toISOString() }] } });
  assert.deepEqual(differences(decoded, decoded), []);
  assert.deepEqual(differences(decoded, undecoded), ['account']);
});

test('null, an empty string and a missing key differ', () => {
  const expected = sent({ a: { city: null }, b: { city: null }, c: { city: null } });
  const actual = sent({ a: { city: null }, b: { city: '' }, c: {} });
  assert.deepEqual(differences(expected, actual), ['b', 'c']);
});

test('items may come in any order, and customers may not', () => {
  const items = [
    { id: 1, orderId: 7 },
    { id: 2, orderId: 7 },
  ];
  assert.deepEqual(differences({ items }, { items: items.toReversed() }), []);
  const customers = [{ id: 1 }, { id: 2 }];
  assert.deepEqual(differences({ customers }, { customers: customers.toReversed() }), [
    'customers',
  ]);
});

test('a wrong answer and wrong stored rows stop the run, and the client is named', () => {
  const expected = { 'customer?n=1': customer, 'signup, stored rows': [['Company 1', null]] };
  requireEqual('latest', expected, structuredClone(expected));
  const wrongAnswer = { ...expected, 'customer?n=1': { id: 2, city: null } };
  assert.throws(
    () => requireEqual('latest', expected, wrongAnswer),
    /latest answers wrongly, so there is no report\.\ncustomer\?n=1/,
  );
  const wrongRows = { ...expected, 'signup, stored rows': [['Company 1', '']] };
  assert.throws(
    () => requireEqual('dev', expected, wrongRows),
    /dev answers wrongly[\s\S]*stored rows/,
  );
});

test("of a new row's id and time, the kind still has to be right", () => {
  const created = (id: unknown, placedAt: unknown) => ({
    checkout: withoutNewValues(sent({ id, placedAt, freight: 5 })),
  });
  const now = new Date();
  const expected = created(1, now);
  assert.deepEqual(differences(expected, created(2, new Date(now.getTime() - 1000))), []);
  assert.deepEqual(differences(expected, created('1', now)), ['checkout']);
  assert.deepEqual(differences(expected, created(1, now.toISOString())), ['checkout']);
  assert.deepEqual(differences(expected, created(1, new Date(now.getTime() - 3_600_000))), [
    'checkout',
  ]);
});
