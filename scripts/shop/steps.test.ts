import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { test } from 'node:test';
import { type Client, type ShopServer, ToolFailed } from './clients.ts';
import type { FreshDatabase } from './database.ts';
import { plainTextOf } from './results.ts';
import { measureSlowQueries, missingAfter, shopsThatWaitFor, waitUntilFinished } from './steps.ts';
import { isRunning } from './usage.ts';

/** A process that stands for a server, and says how many of its connections to each shop are in use. */
function serverWith(inUse: { grown: number; young: number }) {
  const program = spawn('sleep', ['60']);
  const ended = once(program, 'close');
  const asked: string[] = [];
  const server: ShopServer = {
    ...{
      client: { name: 'a made-up server' } as Client,
      url: '',
      pid: program.pid ?? 0,
      stop: () => program.kill(),
    },
    async ask(_, path) {
      asked.push(path);
      const body = { inUse: inUse[path.startsWith('/young') ? 'young' : 'grown'], waiting: 0 };
      return { status: 200, body };
    },
    async howItEnded() {
      await ended;
      return new ToolFailed('The server ended.');
    },
  };
  return { server, asked };
}

const fresh = {} as FreshDatabase;
const shops = {
  grown: <T>(use: (one: FreshDatabase) => Promise<T>) => use(fresh),
  young: <T>(use: (one: FreshDatabase) => Promise<T>) => use(fresh),
};
const PATIENCE = { seconds: 0.5, secondsAfterTimeout: 0.1 };

test('a copy of a shop goes only when the server has finished its work there, also after an error', async () => {
  const inUse = { grown: 3, young: 7 };
  const { server, asked } = serverWith(inUse);
  const { grown } = shopsThatWaitFor(server, shops, 10);
  const start = performance.now();
  setTimeout(() => {
    inUse.grown = 0;
  }, 200);
  const failing = grown(async () => {
    throw new Error('planted');
  });
  await assert.rejects(failing, /planted/);
  assert.ok(performance.now() - start > 190);
  // Asking about the young shop would make the server connect to it, although nothing uses it yet.
  assert.deepEqual([...new Set(asked)], ['/pool']);
  assert.ok(isRunning(server.pid));
  server.stop();
});

test('after a wait in vain, the next ones before a step are short, until the server has finished once', async () => {
  const inUse = { grown: 1, young: 0 };
  const { server } = serverWith(inUse);
  const secondsOfWait = async () => {
    const start = performance.now();
    assert.equal(await waitUntilFinished(server, [server], PATIENCE), false);
    return (performance.now() - start) / 1000;
  };
  assert.ok((await secondsOfWait()) >= PATIENCE.seconds);
  assert.ok((await secondsOfWait()) < PATIENCE.seconds);
  inUse.grown = 0;
  assert.ok(await waitUntilFinished(server, [server], { seconds: 10, secondsAfterTimeout: 10 }));
  inUse.grown = 1;
  assert.ok((await secondsOfWait()) >= PATIENCE.seconds);
  server.stop();
});

test('before a copy goes away, a server that was slow once still gets the whole time', async () => {
  const inUse = { grown: 1, young: 0 };
  const { server } = serverWith(inUse);
  assert.equal(await waitUntilFinished(server, [server], PATIENCE), false);
  setTimeout(() => {
    inUse.grown = 0;
  }, 1000);
  await shopsThatWaitFor(server, shops, 10).grown(async () => undefined);
  assert.ok(isRunning(server.pid));
  server.stop();
});

test('a server that never finishes is stopped, its figures stay, and the rest is not measured', async () => {
  const { server } = serverWith({ grown: 0, young: 1 });
  const { grown, young } = shopsThatWaitFor(server, shops, PATIENCE.seconds);
  assert.equal(await grown(async () => 'figures'), 'figures');
  assert.ok(isRunning(server.pid));
  assert.equal(await young(async () => 'figures'), 'figures');
  assert.ok(!isRunning(server.pid));
  const setting = { shop: server, grown: fresh, young: fresh };
  const missing = await measureSlowQueries(
    setting as unknown as Parameters<typeof measureSlowQueries>[0],
  ).then(() => assert.fail('It was measured.'), missingAfter);
  assert.equal(missing.reason, 'not measured');
  assert.match(plainTextOf(missing.details), /still busy.*so it was stopped/);
});
