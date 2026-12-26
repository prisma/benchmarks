import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { commitOf, versionOf } from './registry.ts';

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

/** What `commitOf` makes of npm's answer. */
async function commitFrom(status: number, answer: unknown): Promise<string> {
  const { mock: npm } = mock.method(globalThis, 'fetch', async () =>
    Response.json(answer, { status }),
  );
  try {
    return await commitOf('8.0.1');
  } finally {
    npm.restore();
  }
}

test('the commit comes from the provenance, not from the other attestation', async () => {
  const resolvedDependencies = [{ digest: { gitCommit: '2708915d16' } }];
  const attestations = [
    {
      predicateType: 'https://github.com/npm/attestation/tree/main/specs/publish/v0.1',
      bundle: statement({ name: '@prisma/orm-postgres' }),
    },
    {
      predicateType: 'https://slsa.dev/provenance/v1',
      bundle: statement({ buildDefinition: { resolvedDependencies } }),
    },
  ];
  assert.equal(await commitFrom(200, { attestations }), '2708915d16');
});

test('a version without provenance has an unknown commit', async () => {
  assert.equal(await commitFrom(404, { error: 'Not found' }), 'unknown');
  assert.equal(await commitFrom(200, { attestations: [] }), 'unknown');
});

test('a registry that fails is an error, and not an unknown commit', async () => {
  await assert.rejects(commitFrom(503, {}), /answered .* with 503/);
});
