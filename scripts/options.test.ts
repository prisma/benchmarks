import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readOptions } from './options.ts';

test('without arguments, the last release is measured on all requests', () => {
  const { builds, requests } = readOptions([]);
  assert.deepEqual(builds, ['latest']);
  assert.equal(requests.length, 10);
});

test('the requests are measured in the usual order, whatever order they are named in', () => {
  assert.deepEqual(readOptions(['--requests', 'signup,customer']).requests, ['customer', 'signup']);
});

test('unknown requests, no rounds and a build named twice are refused', () => {
  assert.throws(() => readOptions(['--requests', 'custmer']), /No such request: custmer/);
  assert.throws(() => readOptions(['--rounds', '0']), /above 0/);
  assert.throws(() => readOptions(['dev', 'dev']), /once/);
});
