import assert from 'node:assert/strict';
import { test } from 'node:test';
import { run } from './processes.ts';

test('no program that the benchmark starts sends telemetry, whatever the caller set', async () => {
  process.env['CHECKPOINT_DISABLE'] = '';
  const names = [
    'CHECKPOINT_DISABLE',
    'DO_NOT_TRACK',
    'PRISMA_DISABLE_TELEMETRY',
    'TURBO_TELEMETRY_DISABLED',
  ];
  const script = `console.log(${JSON.stringify(names)}.map((name) => process.env[name]).join())`;
  assert.equal(await run([process.execPath, '-e', script], '.'), '1,1,1,1');
});

test('a program that fails is named, with what it wrote', async () => {
  const command = [process.execPath, '-e', 'console.error("no such table"); process.exit(3)'];
  await assert.rejects(run(command, '.'), /ended with code 3[\s\S]*no such table/);
});
