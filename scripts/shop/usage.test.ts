import assert from 'node:assert/strict';
import { test } from 'node:test';
import { root } from '../builds.ts';
import { run } from '../processes.ts';
import { allowedCores, onCores } from '../tools.ts';
import { coreBusyMs } from './usage.ts';

test('the busy time of a core grows by the work on it', async () => {
  const [core = 0] = allowedCores;
  const before = coreBusyMs(core);
  const work = 'const end = process.cpuUsage().user + 3e5; while (process.cpuUsage().user < end);';
  const [program, args] = onCores([core], [process.execPath, '-e', work]);
  await run([program, ...args], root);
  assert.ok(coreBusyMs(core) - before >= 290);
});
