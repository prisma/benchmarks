import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requireNode } from './tools.ts';

test('only the version of Node that package.json names may measure', () => {
  requireNode('24.22.3');
  assert.throws(
    () => requireNode('24.24.0'),
    /measures with Node 24\.22\.3, and this is 24\.24\.0/,
  );
});
