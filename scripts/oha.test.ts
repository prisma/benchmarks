import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requireChecksum } from './oha.ts';

const EMPTY = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

test('a program with the expected checksum is accepted, and any other is refused', () => {
  requireChecksum(new Uint8Array(), EMPTY, 'oha');
  assert.throws(() => requireChecksum(new Uint8Array([1]), EMPTY, 'oha'), /is not used/);
});
