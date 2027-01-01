/**
 * Shows that the numbers are true, by measuring what is known: a server with a planted delay, planted
 * stops and a planted use of CPU time, and a planted round trip to the database.
 * It is no *.test.ts, because it needs containers and about a minute, and a quiet machine.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { startApp } from '../clients.ts';
import { quantile } from '../report.ts';
import { allowedCores, requireOnlyRun } from '../tools.ts';
import { CHECK_SIZE } from './answers.ts';
import { withMemoryLimit } from './clients.ts';
import { countsOf, quantileOf } from './counts.ts';
import { prepareMeasuredDatabase } from './database.ts';
import { prepareLoadGenerator, send } from './load.ts';
import { measureRoundTrip } from './network.ts';
import { pausesOf } from './pauses.ts';
import { postgresFromParent, rerunInNetworkOf, startMeasuredPostgres } from './postgres.ts';
import { type Load, type RequestKind, randomOf, trafficOf } from './traffic.ts';
import { cpuReaderOf } from './usage.ts';

const [serverCore = 0, databaseCore = 1, secondDatabaseCore = 2, loadCore = 3] = allowedCores;
const fromParent = postgresFromParent();
if (fromParent === undefined) await requireOnlyRun();
const generator = await prepareLoadGenerator();
const postgres = fromParent ?? startMeasuredPostgres([databaseCore, secondDatabaseCore]);
if (postgres.isIsolated && fromParent === undefined) process.exit(await rerunInNetworkOf(postgres));
// The connection to PostgreSQL would keep this process alive.
after(() => setImmediate(() => process.exit()));

const request: RequestKind = {
  name: 'known',
  version: 1,
  share: 1,
  answerNames: /./,
  next: () => ({ method: 'GET', path: '/', status: 200 }),
};

async function measure(
  planted: { delay?: number; cpu?: number; stop?: number; every?: number },
  load: Load,
  seconds: number,
) {
  const { delay = 0, cpu = 0, stop = 0, every = 0 } = planted;
  const app = join(import.meta.dirname, 'known-server.ts');
  const values = [delay, cpu, stop, every].map(String);
  const command = [...withMemoryLimit(2), process.execPath, app, ...values];
  const server = await startApp('The known server', [serverCore], command);
  try {
    const readCpu = cpuReaderOf(server.pid ?? 0);
    const before = readCpu();
    const stock = { size: CHECK_SIZE, nextCart: () => 1, useOpenOrder() {} };
    const traffic = trafficOf([request], load, seconds, stock, randomOf('known'));
    const sent = await send(generator, [loadCore], server.url, traffic, load, seconds);
    assert.equal(sent.failedKinds.length, 0, sent.firstFailure);
    const times = countsOf(sent.end.map((end, i) => end - (sent.due[i] ?? 0)));
    const late = countsOf(sent.sent.map((at, i) => at - (sent.due[i] ?? 0)));
    return {
      median: quantileOf(times, 0.5),
      p95: quantileOf(times, 0.95),
      perSecond: sent.end.length / ((sent.end.at(-1) ?? 0) / 1e6),
      cpuMs: (readCpu() - before) / sent.end.length,
      pauses: pausesOf(sent),
      late: quantileOf(late, 0.5),
    };
  } finally {
    server.stop();
  }
}

function isBetween(value: number, low: number, high: number, what: string): void {
  console.log(`  ${what}: ${value.toFixed(3)}, expected ${low} to ${high}`);
  assert.ok(value >= low && value <= high, `${what} is ${value}, and not ${low} to ${high}`);
}

test('a server that takes 20 ms to answer', async () => {
  const { median, perSecond, late } = await measure({ delay: 20 }, { perSecond: 200 }, 10);
  isBetween(median, 20, 22, 'median');
  isBetween(perSecond, 185, 215, 'requests per second');
  // Only the median, because on a busy machine any program sometimes wakes up late.
  isBetween(late, 0, 0.2, 'half of the requests were sent late by at most');
});

test('a server that stands still for 300 of every 2000 ms', async () => {
  const { median, p95, pauses } = await measure({ stop: 300, every: 2000 }, { perSecond: 200 }, 20);
  // 15% of the requests come during a stop and wait for up to 300 ms, a third of them, 5% of all, for over
  // 200 ms. So the p95 is 200 ms. A generator that sent nothing while it waits for an answer would show 1 ms.
  isBetween(median, 0, 3, 'median');
  isBetween(p95, 170, 230, 'p95');
  isBetween(pauses.length, 9, 11, 'pauses');
  isBetween(
    quantile(
      pauses.map(({ lengthMs }) => lengthMs),
      0.5,
    ),
    285,
    320,
    'their length',
  );
});

test('a server that uses 5 ms of CPU time for each request', async () => {
  const little = await measure({ cpu: 5 }, { perSecond: 20 }, 10);
  // Beside the 5 ms, there is what Node needs for a request, and for starting to work.
  isBetween(little.cpuMs, 4.9, 6.5, 'CPU time at 20 per second');
  const most = await measure({ cpu: 5 }, { atOnce: 32 }, 5);
  isBetween(most.cpuMs, 4.9, 5.7, 'CPU time at the maximum');
  isBetween(most.perSecond, 170, 200, 'maximum per second');
});

test('a server that does nothing: the load generator can send more than any tool answers', async () => {
  const { perSecond } = await measure({}, { atOnce: 32 }, 5);
  isBetween(perSecond, 8000, 1e6, 'maximum per second');
});

test('the round trip to the database', async () => {
  const { shops, network } = await prepareMeasuredDatabase({ shop: CHECK_SIZE }, postgres);
  await shops.shop(async ({ database }) => {
    network.setRoundTrip(0);
    const without = await measureRoundTrip(database);
    for (const ms of [1, 5]) {
      network.setRoundTrip(ms);
      // It can be a little below, because the time without the delay is a measured one, too, and varies.
      isBetween(
        (await measureRoundTrip(database)) - without,
        ms - 0.1,
        ms * 1.1 + 0.3,
        `added for ${ms} ms`,
      );
    }
    const { median } = await measure({}, { perSecond: 200 }, 5);
    isBetween(median, 0, 2, 'a request to a server, while PostgreSQL is 5 ms away');
  });
});
