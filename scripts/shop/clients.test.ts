import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startShop, ToolFailed } from './clients.ts';

const start = (script: string) =>
  startShop(
    {
      name: 'pg on Node',
      tool: { name: 'pg', version: '1.0.0', packages: [] },
      way: { role: 'main', code: 'calls.ts' },
      runtime: 'Node 1',
      command: [process.execPath, '-e', script],
    },
    '',
  );

test('a server that ends says how, with the last that it wrote', async () => {
  const shop = await start(`
    console.log(1);
    console.error('x'.repeat(20_000) + 'out of heap');
    setTimeout(() => process.kill(process.pid, 'SIGKILL'), 100);`);
  const { message: how } = await shop.howItEnded();
  assert.match(how, /^The server was stopped by SIGKILL\. .*\n.*out of heap$/);
  assert.ok(how.length < 8100);
});

test('a server that does not start is a failure of the tool, with what it wrote', async () => {
  await assert.rejects(start('throw new Error("no such module")'), (error) => {
    assert.ok(error instanceof ToolFailed);
    assert.match(error.message, /ended with code 1[\s\S]*no such module/);
    return true;
  });
});
