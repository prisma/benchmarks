import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commitIn, versionOf } from './registry.ts';

const published = {
  'dist-tags': { latest: '8.0.1', dev: '8.1.0-dev.19' },
  versions: { '8.0.1': {}, '8.1.0-dev.18': {}, '8.1.0-dev.19': {} },
};

test('a tag stands for its version, and a version for itself', () => {
  assert.equal(versionOf('dev', published), '8.1.0-dev.19');
  assert.equal(versionOf('8.1.0-dev.18', published), '8.1.0-dev.18');
});

test('a name that is neither a tag nor a version stands for nothing', () => {
  assert.equal(versionOf('before', published), undefined);
  assert.equal(versionOf('constructor', published), undefined);
});

const statement = (predicate: unknown) => ({
  dsseEnvelope: { payload: Buffer.from(JSON.stringify({ predicate })).toString('base64') },
});

test('the commit comes from the provenance, not from the other attestation', () => {
  const resolvedDependencies = [{ digest: { gitCommit: '2708915d16' } }];
  assert.equal(
    commitIn({
      attestations: [
        {
          predicateType: 'https://github.com/npm/attestation/tree/main/specs/publish/v0.1',
          bundle: statement({ name: '@prisma/orm-postgres' }),
        },
        {
          predicateType: 'https://slsa.dev/provenance/v1',
          bundle: statement({ buildDefinition: { resolvedDependencies } }),
        },
      ],
    }),
    '2708915d16',
  );
});

test('a version without provenance has an unknown commit', () => {
  assert.equal(commitIn({ attestations: [] }), 'unknown');
});
