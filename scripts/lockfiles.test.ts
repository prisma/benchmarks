import assert from 'node:assert/strict';
import { test } from 'node:test';
import { differingPackages, packagesIn } from './lockfiles.ts';

const lockfile = (...packages: string[]) => `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      pg:
        specifier: 8.22.0

packages:

${packages.map((name) => `  ${name}:\n    resolution: {integrity: sha512-a==}\n    engines: {node: '>=18'}\n`).join('\n')}
snapshots:

  other@9.9.9: {}
`;

test('the packages of a lockfile are listed with their versions, and nothing else is', () => {
  assert.deepEqual(packagesIn(lockfile('arktype@2.2.9', "'@ark/util@0.56.0'")), [
    'arktype@2.2.9',
    '@ark/util@0.56.0',
  ]);
});

test('equal lockfiles have no differing packages', () => {
  const one = lockfile('arktype@2.2.9', "'@ark/util@0.56.0'");
  assert.deepEqual(differingPackages([packagesIn(one), packagesIn(one)]), []);
});

test('another version, a second version and a missing package differ, and our own do not', () => {
  const first = lockfile('arktype@2.2.9', 'pathe@2.0.3', "'@ark/util@0.56.0'", 'pg@8.22.0');
  const second = lockfile(
    'arktype@2.3.0',
    'pathe@1.1.2',
    'pathe@2.0.3',
    "'@prisma/orm-framework@8.0.1'",
    'pg@8.22.0',
  );
  assert.deepEqual(differingPackages([first, second].map(packagesIn)), [
    '@ark/util 0.56.0 / none',
    'arktype 2.2.9 / 2.3.0',
    'pathe 2.0.3 / 1.1.2 and 2.0.3',
  ]);
});
