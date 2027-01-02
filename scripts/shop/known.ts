/**
 * Shows that the numbers are true, by measuring what is known: a server with a planted delay, planted
 * stops and a planted use of CPU time, and a planted round trip to the database.
 * It is no *.test.ts, because it needs containers and about a minute, and a quiet machine.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { root } from '../builds.ts';
import { startApp } from '../clients.ts';
import { quantile } from '../report.ts';
import { allowedCores, requireOnlyRun } from '../tools.ts';
import { CHECK_SIZE } from './answers.ts';
import { type Client, type ShopServer, startShop } from './clients.ts';
import { measureColdStarts, timeOfColdStart } from './cold-starts.ts';
import { countsOf, quantileOf, sizeOf } from './counts.ts';
import { type FreshDatabase, prepareMeasuredDatabase } from './database.ts';
import { prepareLoadGenerator, send } from './load.ts';
import { measureMemory } from './memory.ts';
import { measureRoundTrip } from './network.ts';
import { pausesOf } from './pauses.ts';
import { PLANS } from './plans.ts';
import { postgresFromParent, rerunInNetworkOf, startMeasuredPostgres } from './postgres.ts';
import { type CountedCase, countQueries, prepareToCount } from './queries.ts';
import { type QueryLog, startQueryLog } from './query-log.ts';
import { type Measurement, plainTextOf } from './results.ts';
import { withMemoryLimit } from './server-slice.ts';
import { measureSlowQueries, missingAfter, shopsThatWaitFor } from './steps.ts';
import { memoryAtQuarter } from './tables.ts';
import {
  type Load,
  type RequestKind,
  randomOf,
  tokenOf,
  trackingNumberOf,
  trafficOf,
} from './traffic.ts';
import { cpuReaderOf, isRunning } from './usage.ts';
import { measureCommit, prepareWalDelay, requireWalDelay } from './wal-delay.ts';

const PLANTED_APP = 'scripts/shop/known-queries-app.ts';
const [serverCore = 0, databaseCore = 1, secondDatabaseCore = 2, loadCore = 3] = allowedCores;
const fromParent = postgresFromParent();
if (fromParent === undefined) await requireOnlyRun();
const generator = await prepareLoadGenerator();
const walDelayLibrary = await prepareWalDelay();
const postgres =
  fromParent ?? startMeasuredPostgres([databaseCore, secondDatabaseCore], walDelayLibrary);
if (postgres.isIsolated && fromParent === undefined) process.exit(await rerunInNetworkOf(postgres));
// The connection to PostgreSQL would keep this process alive.
after(() => setImmediate(() => process.exit()));

test("a write of PostgreSQL's log takes 1 ms, and two connections wait for each other", async () => {
  const alone = await requireWalDelay(walDelayLibrary, () => measureCommit(postgres.url));
  isBetween(alone, 1, 2, 'ms of a commit, one connection');
  // On a disk, too, a commit waits for the rest of the write that is under way, and then for its own.
  const beside = await measureCommit(postgres.url, 2);
  isBetween(beside / alone, 1.5, 3, 'times as long with two connections');
});

const request: RequestKind = {
  name: 'product page',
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
    const stock = { size: CHECK_SIZE, nextCart: () => 1, useOpenOrder() {}, nextBatch: () => 1 };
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

let prepared: ReturnType<typeof prepareMeasuredDatabase<'shop' | 'other'>> | undefined;
/** Not before the tests above, so that it takes nothing from what they measure. */
const database = () => {
  prepared ??= prepareMeasuredDatabase({ shop: CHECK_SIZE, other: CHECK_SIZE }, postgres);
  return prepared;
};

test('the round trip to the database', async () => {
  const { shops, network } = await database();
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

/** The cases of the slow queries on an app with `pg`, in the small shops. */
async function measureCases(
  code: string,
  {
    answers,
    plant,
    afterwards,
  }: {
    answers: number;
    plant?: (grown: FreshDatabase) => Promise<unknown>;
    afterwards?: (shop: ShopServer, grown: FreshDatabase) => Promise<unknown>;
  },
) {
  const data = await database();
  const both = { ...data, shops: { grown: data.shops.shop, young: data.shops.other } };
  const client: Client = {
    ...{ name: code, runtime: 'Node', tool: { name: 'pg', version: '', packages: [] } },
    ...{ way: { role: 'faster option', option: 'relationJoins', code }, slowQueries: {} },
    command: [process.execPath, join(root, code)],
  };
  const plan = {
    ...{ ...PLANS.short, caseWarmUpSeconds: 0.2, caseAnswers: answers },
    sizes: { grown: CHECK_SIZE, young: CHECK_SIZE },
  };
  const measurements = await data.shops.shop((grown) =>
    data.shops.other(async (young) => {
      await plant?.(grown);
      const shop = await startShop(client, grown.url, {
        ...{ limits: { cores: [serverCore], memoryGb: 2 }, youngDatabaseUrl: young.url },
      });
      try {
        const copies = shopsThatWaitFor(shop, {
          grown: (use) => use(grown),
          young: (use) => use(young),
        });
        const setting = { client, shop, database: both, generator, loadCore, plan, id: 'known' };
        const measured = await copies.grown(() =>
          copies.young(() => measureSlowQueries({ ...setting, grown, young })),
        );
        await afterwards?.(shop, grown);
        return measured;
      } finally {
        shop.stop();
      }
    }),
  );
  assert.equal(measurements.length, 6);
  return measurements;
}

test('a case whose index can not be made has no figures, and all others have theirs', async () => {
  const measurements = await measureCases('shop/pg/app.ts', {
    answers: 2,
    // An index with the name that two of the cases want to give.
    plant: ({ database }) =>
      database.query('create index order_customer_and_id on "Order" ("placedAt")'),
  });
  for (const { conditions, figures, missing } of measurements) {
    const isPlanted = conditions.indexes === 'also one on customer and order id';
    assert.equal(missing?.reason, isPlanted ? 'the test failed' : undefined);
    assert.equal(figures === undefined, isPlanted);
  }
});

test('the database can go away after the last step, because the server has finished its work', async () => {
  const measurements = await measureCases('scripts/shop/planted-slow-release-app.ts', {
    answers: 2,
    async afterwards(shop, { database }) {
      // As dropping the database does. In `pg`, it ends a process that uses one of these connections.
      await database.query(
        'select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()',
      );
      await new Promise((resolve) => setTimeout(resolve, 500));
      assert.ok(isRunning(shop.pid));
    },
  });
  for (const { figures } of measurements) assert.ok(figures);
});

test('a step in which half of the requests fail says what was seen all the same', async () => {
  const answers = 4;
  const measurements = await measureCases('scripts/shop/planted-failures-app.ts', { answers });
  const isPlanted = ({ conditions }: Measurement) => conditions.taskSize?.name === '50 customers';
  const failed = measurements.filter(isPlanted);
  assert.equal(failed.length, 4);
  for (const each of measurements) assert.equal(each.figures === undefined, isPlanted(each));
  for (const { missing } of failed) {
    assert.equal(missing?.reason, 'the tool failed');
    assert.equal(missing.failedRequests?.failed, answers / 2);
    const { responseTimes = [], machine } = missing.observed ?? {};
    assert.equal(sizeOf(responseTimes), answers / 2);
    assert.ok(machine);
    isBetween(machine.busyCores.server, 0, 1.1, 'busy cores of the server');
    isBetween(machine.measuredRoundTripMs[0], 0.9, 6, 'round trip before the step');
  }
});

/**
 * Each server keeps so many bytes of each product page and each page of a category, or soon stops answering these. They
 * run at the same time.
 */
async function measureLeaks(
  leaks: readonly (number | 'hang')[],
  {
    seconds,
    memoryGb = 2,
    togetherGb,
    isBeside = false,
  }: { seconds: number; memoryGb?: number; togetherGb?: number; isBeside?: boolean },
) {
  const data = await database();
  const code = 'scripts/shop/planted-memory-app.ts';
  const how = isBeside ? ['beside'] : [];
  const clients = leaks.map(
    (bytes, i): Client => ({
      ...{ name: `pg ${i}, planted: ${bytes}`, runtime: 'Node' },
      tool: { name: 'pg', version: String(i), packages: [] },
      ...{
        way: { role: 'main', code },
        command: [
          ...[process.execPath, join(root, code)],
          ...(bytes === 'hang' ? ['0', 'hang'] : [String(bytes), ...how]),
        ],
      },
    }),
  );
  const measurements = await measureMemory({
    ...{ clients, generator, loadCore, id: 'known', ...(togetherGb && { togetherGb }) },
    database: { ...data, shops: { grown: data.shops.shop, young: data.shops.other } },
    limits: { cores: [serverCore], memoryGb },
    plan: {
      ...{ ...PLANS.short, memoryLittleSeconds: 2, memorySteadySeconds: seconds },
      ...{ memoryEverySeconds: 1, sizes: { grown: CHECK_SIZE, young: CHECK_SIZE } },
    },
  });
  return leaks.map((_, i) => {
    const [little, steady] = measurements.filter(({ tool }) => tool.version === String(i));
    assert.ok(little && steady);
    return { little, steady };
  });
}

test('a server that leaks is told from one that does not', async () => {
  const seconds = 40;
  // 80 of 100 requests per second leak, so in the second half, this is about 80 MB.
  const [leaking, usual] = await measureLeaks([50_000, 0], { seconds });
  const grownIn = (measurement: Measurement | undefined) => {
    const [half, end] = [2, 4].map((quarter) =>
      memoryAtQuarter(measurement?.figures?.memoryOverTime ?? [], quarter, seconds),
    );
    return (end ?? Number.NaN) - (half ?? Number.NaN);
  };
  const inUse = leaking?.steady.figures?.memoryInUse ?? [];
  isBetween(grownIn(leaking?.steady), 50, 130, 'MB more in the second half');
  // From the first to the last collection, whenever they were.
  isBetween((inUse.at(-1)?.mb ?? 0) - (inUse[0]?.mb ?? 0), 50, 170, 'MB more in use');
  isBetween(grownIn(usual?.steady), -40, 30, 'MB more without the leak');
  isBetween(usual?.little.figures?.memoryMb ?? 0, 50, 200, 'MB with little traffic');
});

for (const isBeside of [false, true]) {
  const who = isBeside ? 'Linux' : 'V8';
  test(`a server that ${who} ends for its memory has a reason of its own, and the other goes on`, async () => {
    const setting = { seconds: 15, memoryGb: 0.3, isBeside };
    const [leaking, usual] = await measureLeaks([500_000, 0], setting);
    const { missing } = leaking?.steady ?? {};
    assert.equal(missing?.reason, 'ran out of memory');
    assert.match(plainTextOf(missing.details), isBeside ? /SIGKILL/ : /heap out of memory/);
    assert.ok((missing.observed?.memoryOverTime?.length ?? 0) > 1);
    assert.ok(usual?.steady.figures?.memoryOverTime);
  });
}

test('servers that leak are stopped before all together reach their limit, and the others go on', async () => {
  const seconds = 20;
  const servers = await measureLeaks([500_000, 500_000, 0, 0], { seconds, togetherGb: 1 });
  const [first, second, ...usual] = servers.map(({ steady }) => steady);
  const stopped = [first, second].filter((each) => each?.missing);
  assert.ok(stopped.length > 0);
  for (const each of stopped) {
    assert.equal(each?.missing?.reason, 'stopped to leave memory for the others');
    const over = each.missing.observed?.memoryOverTime ?? [];
    assert.ok((over.at(-1)?.mb ?? 0) > 2 * (over[0]?.mb ?? Number.NaN));
  }
  for (const { figures } of usual) {
    assert.ok((figures?.memoryOverTime?.at(-1)?.second ?? 0) >= seconds);
    isBetween(figures?.sharedCoreBusy ?? 0, 0.05, 1.05, 'of the shared core');
  }
});

test('a server that stops answering while the core has time left has failed by itself', async () => {
  const servers = await measureLeaks(['hang', 0], { seconds: 15 });
  const [hanging, usual] = servers.map(({ steady }) => steady);
  assert.equal(hanging?.missing?.reason, 'the tool failed');
  assert.ok((hanging.missing.failedRequests?.failed ?? 0) > 500);
  assert.ok(hanging.missing.observed?.memoryOverTime?.length);
  assert.ok(usual?.figures?.memoryOverTime);
  assert.equal(usual.figures.failedRequests, undefined);
});

test('a cold start is timed from the start of the runtime', async () => {
  const limits = { cores: [serverCore], memoryGb: 2 };
  const code = `
    const end = performance.now() + 300;
    while (performance.now() < end);
    const server = require('node:http').createServer((_, response) => response.end('{"id":7}'));
    server.listen(0, '127.0.0.1', () => console.log(server.address().port));`;
  const command = [process.execPath, '-e', code];
  // Node itself needs some of it.
  isBetween(await timeOfColdStart({ name: 'known', command }, 7, limits), 320, 500, 'ms');
  await assert.rejects(
    timeOfColdStart({ name: 'known', command }, 8, limits),
    /The first answer had the status 200/,
  );
});

test('a server that fails at its first request has failed by itself, and not in the test', async () => {
  const limits = { cores: [serverCore], memoryGb: 0.3 };
  const reasonAfter = async (handler: string) => {
    const code = `
      const server = require('node:http').createServer((_, response) => { ${handler} });
      server.listen(0, '127.0.0.1', () => console.log(server.address().port));`;
    const command = [process.execPath, '-e', code];
    return timeOfColdStart({ name: 'known', command }, 7, limits).then(
      () => assert.fail('It answered.'),
      missingAfter,
    );
  };
  const [crash, closed, noJson, tooMuch] = [
    await reasonAfter("throw new Error('planted')"),
    await reasonAfter('response.destroy()'),
    await reasonAfter("response.end('<p>')"),
    await reasonAfter('const all = []; for (;;) all.push(Buffer.alloc(1e7, 1));'),
  ];
  for (const { reason } of [crash, closed, noJson]) assert.equal(reason, 'the tool failed');
  assert.match(plainTextOf(crash.details), /planted/);
  assert.equal(tooMuch.reason, 'ran out of memory');
});

test('if some new servers fail, the times of the others stay', async () => {
  const data = await database();
  const code = `
    const server = require('node:http').createServer(({ url }, response) => {
      const id = Number(url.split('/').pop());
      if (id % 2 === 0) throw new Error('planted');
      response.end(JSON.stringify({ id }));
    });
    server.listen(0, '127.0.0.1', () => console.log(server.address().port));`;
  const command = [process.execPath, '-e', code];
  const client: Client = {
    ...{ name: 'known', runtime: 'Node', command, bundle: { command } },
    ...{ tool: { name: 'pg', version: '', packages: [] }, way: { role: 'main', code: '' } },
  };
  const [measurement] = await measureColdStarts({
    clients: [client],
    database: { ...data, shops: { grown: data.shops.shop, young: data.shops.other } },
    limits: { cores: [serverCore], memoryGb: 2 },
    plan: { ...PLANS.short, coldStarts: 4 },
  });
  const { firstAnswersMs, failedRequests } = measurement?.figures ?? {};
  // The round that isn't counted is the fifth, and its product is an odd or an even one.
  assert.equal(firstAnswersMs?.length, 2);
  assert.ok(failedRequests?.failed === 2 || failedRequests?.failed === 3);
  assert.match(plainTextOf(failedRequests.firstFailure), /planted/);
});

test('planted queries, in a chain and side by side', async () => {
  const { shops, network } = await database();
  network.setRoundTrip(0);
  /** Starts an app whose queries are noted, with a database of its own, because the counting uses up carts. */
  const withApp = <T>(
    app: string,
    use: (shop: ShopServer, log: QueryLog, fresh: FreshDatabase) => Promise<T>,
  ) =>
    shops.shop(async (fresh) => {
      await prepareToCount(fresh);
      const log = await startQueryLog(fresh.url);
      const client: Client = {
        ...{ name: app, runtime: 'Node', tool: { name: 'pg', version: '', packages: [] } },
        way: { role: 'main', code: app },
        command: [process.execPath, join(root, app)],
      };
      const shop = await startShop(client, log.through(fresh.url));
      try {
        return await use(shop, log, fresh);
      } finally {
        shop.stop();
        log.close();
      }
    });
  const numbersIn = (cases: readonly CountedCase[]) =>
    new Map<string, (number | undefined)[]>(
      cases.map(({ request, counted }) => [
        request.name,
        [counted?.statements.length, counted?.longestChain],
      ]),
    );
  const usual = numbersIn(await withApp('shop/pg/app.ts', countQueries));
  const plantedCases = await withApp(PLANTED_APP, countQueries);
  const planted = numbersIn(plantedCases);
  // The request that fails has no numbers, and the one after it does.
  assert.deepEqual(
    plantedCases.flatMap(({ request, missing }) =>
      missing ? [[request.name, missing.reason]] : [],
    ),
    [['all orders', 'the tool failed']],
  );
  const recordsOf = (name: string) =>
    plantedCases.find(({ request }) => request.name === name)?.counted?.records;
  const loadedFor = (name: string) => {
    const records = recordsOf(name);
    assert(records && 'loaded' in records);
    const loaded = Map.groupBy(
      records.loaded.flatMap((each) => Object.entries(each)),
      ([model]) => model,
    );
    const sums = [...loaded].map(([model, all]) => [model, all.reduce((a, [, n]) => a + n, 0)]);
    return [Object.fromEntries(sums), records.inAnswer];
  };
  const [page, pageAnswer] = loadedFor('product page');
  assert.deepEqual(page, { ...pageAnswer, Customer: 3 });
  const [category, categoryAnswer] = loadedFor('category');
  assert.deepEqual(category, { ...categoryAnswer, Customer: 1, Order: 2 });
  assert.match(JSON.stringify(recordsOf('my orders')), /name.* comes from no table/);

  for (const { name, path, without, withPlanted } of [
    { name: 'product page', path: '/products/1', without: [1, 1], withPlanted: [2, 2] },
    { name: 'category', path: '/categories/1?page=1', without: [1, 1], withPlanted: [2, 1] },
    { name: 'my orders', path: '/orders', without: [2, 2], withPlanted: [5, 4] },
    {
      ...{ name: 'order by tracking number', path: `/tracking/${trackingNumberOf(1)}` },
      ...{ without: [2, 2], withPlanted: [7, 7] },
    },
  ]) {
    assert.deepEqual(usual.get(name), without, name);
    assert.deepEqual(planted.get(name), withPlanted, `${name}, with planted queries`);

    // Shown in another way: if each answer of PostgreSQL is held back 50 ms longer, the answer of the app
    // comes later by 50 ms for each statement in the chain.
    await withApp(PLANTED_APP, async (shop, log) => {
      const timeWith = async (holdMs: number) => {
        const times: number[] = [];
        for (let i = 0; i < 3; i++) {
          const start = performance.now();
          await log.record(holdMs, () => shop.ask('GET', path, tokenOf(7)));
          times.push(performance.now() - start);
        }
        return Math.min(...times);
      };
      await timeWith(0);
      const delays = ((await timeWith(70)) - (await timeWith(20))) / 50;
      const chain = withPlanted[1] ?? 0;
      isBetween(delays, chain - 0.3, chain + 0.3, `${name}, delays one after the other`);
    });
  }
});
