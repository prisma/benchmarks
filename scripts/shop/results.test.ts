import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { Problem } from './answers.ts';
import { type Client, ToolFailed } from './clients.ts';
import { countsOf } from './counts.ts';
import { GROWN, YOUNG } from './database.ts';
import {
  foreignText,
  type Measurement,
  type Missing,
  type Run,
  readRun,
  writeRun,
} from './results.ts';
import {
  cpuOverTimeOf,
  failuresIn,
  lastStepsOf,
  measurementsWithoutFigures,
  missingAfter,
  missingForKind,
  type PlannedStep,
  stepsOf,
  stockOf,
  TooManyFailed,
  waitUntilIdle,
  withoutWrongFigures,
} from './steps.ts';
import { bottleneckOf, shownLoadedRecords, tablesOf } from './tables.ts';
import { REQUESTS } from './traffic.ts';

const folder = mkdtempSync(join(tmpdir(), 'results-'));
after(() => rmSync(folder, { recursive: true }));

const client: Client = {
  name: 'pg 1.0.0 on Node 1',
  tool: { name: 'pg', version: '1.0.0', packages: ['pg@1.0.0'] },
  way: { role: 'main', code: 'calls.ts' },
  runtime: 'Node 1',
  command: [],
};
const stock = { openCarts: 10_000, cartsToCheckOut: 1, openOrders: 1 };
const plan = {
  sizes: { young: { ...YOUNG, ...stock }, grown: { ...GROWN, ...stock } },
  ...{
    warmUpSeconds: 1,
    youngWarmUpSeconds: 1,
    aloneWarmUpSeconds: 1,
    maximumSeconds: 1,
    trafficSeconds: 1,
  },
  aloneSeconds: 1,
  ...{
    singleWarmUpSeconds: 1,
    singleSeconds: 1,
    caseWarmUpSeconds: 1,
    shareOfWarmUpRequests: 1,
    caseAnswers: 50,
    manyCaseAnswers: 50,
    paymentSeconds: 1,
  },
};
/** As if every step had been measured, with a median of `ms`. */
const measured = (one: Client, ms: number) =>
  measurementsWithoutFigures(one, plan, 'PostgreSQL 1.0', {
    reason: 'the test failed',
    details: foreignText(''),
  }).map(({ missing, ...each }) => {
    if (missing?.reason === 'left out on purpose') return { ...each, missing };
    const responseTimes = countsOf([...Array(150).fill(ms * 1000), ...Array(50).fill(9000)]);
    const machine = {
      ...{
        busyCores: { server: 0.96, database: 1, loadGenerator: 0.1, onLoadCore: 0.1 },
        stolenCores: 0,
      },
      measuredRoundTripMs: [1, 1] as [number, number],
    };
    return { ...each, figures: { perSecond: 1234, cpuMsPerRequest: ms, responseTimes, machine } };
  });
const measurements = measured(client, 4);
const run: Omit<Run, 'format'> = {
  id: 'one',
  start: '2026-12-31T00:00:00.000Z',
  benchmarkCommit: 'abc',
  machine: { processor: foreignText('x'), cores: 4, memoryGb: 12, system: foreignText('Linux') },
  databaseSettings: {},
  databaseContainer: { engine: 'docker 1', network: 'bridge' },
  clientOrder: [client.name],
  packages: {},
  measurements,
};

test('a run is read back as it was written, and its tables follow from the file alone', () => {
  const file = join(folder, 'new/run.json');
  writeRun(file, run);
  assert.deepEqual(readRun(file), { format: 2, ...run });
  const row = /^\| checkout, alone, 10 per second \| 4\.0\d, (8\.9|9\.0)\d \|$/m;
  assert.match(tablesOf(readRun(file)), row);
});

test('a file of another form is refused, and so is a measurement without figures or a reason', () => {
  const file = join(folder, 'run.json');
  writeRun(file, run);
  writeFileSync(file, readFileSync(file, 'utf8').replace('"format": 2', '"format": 1'));
  assert.throws(() => readRun(file), /has format 1/);
  const [first] = measurements;
  assert(first);
  const { figures: _, ...without } = first;
  writeRun(file, { ...run, measurements: [without] });
  assert.throws(() => readRun(file), /a reason why/);
});

const problem = (answerName: string, reason: Problem['reason'] = 'wrong answers'): Problem => ({
  ...{ answerName, reason, details: `${answerName}: details` },
});
const usualIn = (shopName: 'grown' | 'young') => ({ shopName, askedInOtherWays: false });
const inGrown = measurements.filter(({ conditions }) => conditions.shop.name === 'grown');
/** For each task, the reason why it has no figures. */
const reasonsAfter = (...problems: Problem[]) =>
  Object.fromEntries(
    withoutWrongFigures(client, inGrown, usualIn('grown'), problems).map(({ task, missing }) => [
      task.name,
      missing?.reason,
    ]),
  );

test('a problem takes the figures only from its request and from the whole traffic', () => {
  const tasks = ['whole traffic', ...REQUESTS.map(({ name }) => name)];
  const none = Object.fromEntries(tasks.map((name) => [name, undefined]));
  const wrong = 'wrong answers';
  assert.deepEqual(reasonsAfter(), none);
  assert.deepEqual(reasonsAfter(problem('GET /products/499')), {
    ...{ ...none, 'whole traffic': wrong, 'product page': wrong },
  });
  assert.deepEqual(reasonsAfter(problem('stored orders')), {
    ...{ ...none, 'whole traffic': wrong, checkout: wrong },
  });
  assert.deepEqual(reasonsAfter(problem('GET /tracking/unknown')), {
    ...{ ...none, 'order by tracking number': wrong },
  });
  const all = reasonsAfter(problem('something else'));
  assert.deepEqual(Object.values(all), Array(tasks.length).fill(wrong));
});

test('a request that was not answered is a failure, also if it left wrong rows behind', () => {
  const reasons = reasonsAfter(
    problem('stored orders'),
    problem('POST /checkout/1', 'the tool failed'),
    problem('GET /products/1'),
  );
  assert.equal(reasons['checkout'], 'the tool failed');
  assert.equal(reasons['product page'], 'wrong answers');
  assert.equal(reasons['my orders'], undefined);
});

test('wrong answers after a step in which too many requests failed give the reason, and what was seen stays', () => {
  const observed = { responseTimes: countsOf([1000]) };
  const failedRequests = { failed: 2, sent: 4, firstFailure: foreignText('no answer') };
  const details = foreignText('2 of 4 requests failed');
  const missing: Missing = { reason: 'the tool failed', details, failedRequests, observed };
  const failed = inGrown.map(({ figures: _, ...each }) => ({ ...each, missing }));
  const missingAfterCheck = (...problems: Problem[]) =>
    withoutWrongFigures(client, failed, usualIn('grown'), problems).map((each) => each.missing);
  const wrong = problem('something else');
  const expected = { failedRequests, observed, reason: wrong.reason };
  for (const each of missingAfterCheck(wrong)) {
    assert.deepEqual(each, { ...expected, details: foreignText(wrong.details) });
  }
  // That the tool failed is in the record already, with more than the check knows.
  for (const each of missingAfterCheck(problem('something else', 'the tool failed'))) {
    assert.deepEqual(each, missing);
  }
});

test('only an error that says so blames the tool', () => {
  assert.equal(missingAfter(new ToolFailed('It ended')).reason, 'the tool failed');
  assert.equal(missingAfter(new Error('No space for a copy')).reason, 'the test failed');
});

test('the course of the CPU time counts the answers between two readings', () => {
  const start = 1_000_000;
  const readings = [0, 5000, 10_000].map((at, i) => ({ at: start + at, server: i * 100 }));
  const end = [...Array(50).fill(1_000_000), ...Array(100).fill(6_000_000)];
  assert.deepEqual(cpuOverTimeOf(readings, { start, end }), [
    { second: 5, cpuMsPerRequest: 2 },
    { second: 10, cpuMsPerRequest: 1 },
  ]);
});

test('the limit is the app, then the database, then the connections, and otherwise not known', () => {
  const machine = (server: number, database: number, timesAllInUse: number) => ({
    ...{ busyCores: { server, database, loadGenerator: 0.1, onLoadCore: 0.1 }, stolenCores: 0 },
    ...{ measuredRoundTripMs: [1, 1] as [number, number] },
    connections: {
      timesAsked: 100,
      averageInUse: 10,
      timesAllInUse,
      timesWaitedFor: timesAllInUse,
    },
  });
  assert.equal(bottleneckOf(machine(0.96, 1.9, 100)), 'app');
  assert.equal(bottleneckOf(machine(0.9, 1.7, 100)), 'database');
  assert.equal(bottleneckOf(machine(0.9, 1.69, 100)), 'connections');
  assert.equal(bottleneckOf(machine(0.9, 1.69, 50)), 'not known');
});

test('up to 1% of failed requests are stored beside the figures, and more are a failure of the tool', () => {
  const sent = { kind: [...Array(990).fill(0), ...Array(99).fill(1)], firstFailure: 'no answer' };
  const firstFailure = foreignText('no answer');
  assert.equal(failuresIn({ ...sent, failedKinds: [] }), undefined);
  const few = { ...sent, failedKinds: Array(10).fill(0) };
  assert.deepEqual(failuresIn(few), { failed: 10, sent: 1099, firstFailure });
  assert.equal(failuresIn(few, 1), undefined);

  const error = failuresIn({ ...sent, failedKinds: Array(12).fill(0) });
  assert(error instanceof TooManyFailed && error instanceof ToolFailed);
  // All that failed are of kind 0. Kind 1 has no figures either, but its own count.
  assert.deepEqual(missingAfter(error).failedRequests, { failed: 12, sent: 1101, firstFailure });
  assert.deepEqual(missingForKind(error, 1).failedRequests, { failed: 0, sent: 99, firstFailure });
  assert.equal(missingForKind(error, 1).observed, undefined);

  const inAll = { responseTimes: countsOf([1000, 2000]) };
  error.observed = { inAll, inKind: (kind) => ({ responseTimes: countsOf([kind * 1000]) }) };
  assert.deepEqual(missingAfter(error).observed, inAll);
  assert.deepEqual(missingForKind(error, 1).observed, { responseTimes: countsOf([1000]) });

  // Few of all, and too many of the kind that failed.
  const ofKind = failuresIn({ ...sent, failedKinds: [1, 1] }, 1);
  assert(ofKind instanceof TooManyFailed);
  assert.match(ofKind.message, /2 of 101 requests failed/);
});

test('each cart and each open order is handed out once, and the run says how many were', () => {
  const supply = stockOf({ ...plan.sizes.grown, cartsToCheckOut: 3, openOrders: 1 });
  assert.deepEqual([supply.nextCart(), supply.nextCart()], [1, 2]);
  supply.useOpenOrder();
  assert.throws(() => supply.useOpenOrder(), /ran out of open orders/);
  const used = { carts: { used: 2, of: 3 }, openOrders: { used: 1, of: 1 } };
  assert.deepEqual(supply.used(), used);
});

test('a tool that could not be measured has the conditions of one that was, so that its failure is found', () => {
  for (const { conditions } of measurements) assert.equal(conditions.database, 'PostgreSQL 1.0');
});

test('a wrong answer of one shop takes no figures from the other', () => {
  const after = withoutWrongFigures(client, measurements, usualIn('young'), [
    problem('GET /products/499'),
  ]);
  const wrong = after.filter(({ missing }) => missing);
  assert.deepEqual(
    wrong.map(({ task, conditions }) => [task.name, conditions.shop.name]),
    [['product page', 'young']],
  );
});

const faster: Client = {
  ...client,
  way: { role: 'faster option', option: 'relationJoins', code: 'calls.ts' },
  requestsAlone: ['checkout', 'my orders'],
};

test('a faster option has the maximum of the whole traffic, and its requests alone in both shops', () => {
  const steps = stepsOf(plan, faster).filter(({ leftOut }) => leftOut === undefined);
  const alone = steps.filter(({ step }) => step.startsWith('alone'));
  assert.deepEqual(
    alone
      .map(({ step, shopName, requests }) => `${step}, ${shopName}, ${requests[0]?.name}`)
      .sort(),
    ['checkout', 'my orders']
      .flatMap((name) => [
        `alone, little traffic, grown, ${name}`,
        `alone, little traffic, young, ${name}`,
        `alone, maximum, grown, ${name}`,
      ])
      .sort(),
  );
  assert.deepEqual(
    steps
      .filter(({ step }) => !step.startsWith('alone'))
      .map(({ step, shopName, roundTripMs }) => `${step}, ${shopName}, ${roundTripMs} ms`),
    [
      'warm-up, grown, 1 ms',
      'whole traffic, maximum, grown, 1 ms',
      'whole traffic, maximum, grown, 5 ms',
      'warm-up, young, 1 ms',
    ],
  );
});

test('what is left out on purpose has a record that says so, also if the tool fails or answers wrongly', () => {
  const failed = measurementsWithoutFigures(faster, plan, 'PostgreSQL 1.0', {
    ...{ reason: 'the tool failed', details: foreignText('') },
  });
  assert.equal(failed.length, measurements.length);
  const leftOut = withoutWrongFigures(faster, failed, usualIn('grown'), [
    problem('something else'),
  ]).filter(({ missing }) => missing?.reason === 'left out on purpose');
  // The whole traffic at 4 rates, with 8 requests in it, and 8 requests in 3 steps alone.
  assert.equal(leftOut.length, 4 * 9 + 8 * 3);
});

test('the records that a request loads are compared with its answer, without those of the login check', () => {
  const statementWith = (records: Record<string, number>) => ({
    ...{ id: '', rowsReturned: 1, bytesReturned: 1, records },
  });
  const queries = {
    ...{ request: '', longestChain: 1, recordsInAnswer: { Order: 3, Customer: 50 } },
    statements: [statementWith({ Session: 1 }), statementWith({ Customer: 50, Order: 3 })],
  };
  assert.equal(shownLoadedRecords(queries), 'the same');
  const statements = [...queries.statements, statementWith({ Order: 9 })];
  assert.equal(shownLoadedRecords({ ...queries, statements }), '12 Order, 50 Customer');
  assert.equal(
    shownLoadedRecords({ ...queries, recordsNotCounted: { details: foreignText('x') } }),
    'not counted',
  );
});

const PACKING = 'next order to pack';
const prepared: Client = {
  ...client,
  way: { role: 'faster option', option: 'prepared queries', code: 'calls.ts' },
  requestsWithOptionOnlyAlone: [PACKING],
};

test('a request that has the option only alone is sent so only alone, and the records of the traffic say so', () => {
  const size = { ...GROWN, ...stock };
  const pathsIn = (isAlone: boolean) =>
    new Set(
      stepsOf(plan, prepared)
        .filter(({ step, onlyPrepares }) => !onlyPrepares && step.startsWith('alone') === isAlone)
        .flatMap(({ requests }) => requests.filter(({ name }) => name === PACKING))
        .map(
          ({ next }) =>
            next({ size, nextCart: () => 1, useOpenOrder() {}, nextBatch: () => 1 }, () => 0).path,
        ),
    );
  assert.deepEqual([...pathsIn(true)], ['/packing?way=prepared-queries']);
  assert.deepEqual([...pathsIn(false)], ['/packing']);
  for (const { step, way } of measured(prepared, 3)) {
    assert.deepEqual(way.mainWayFor, step.startsWith('alone') ? undefined : [PACKING]);
  }
});

const withOtherWay: Client = {
  ...client,
  otherWays: { category: { role: 'faster option', option: 'links counted', code: 'x.ts' } },
};

test('only what the whole traffic does not send is warmed up by itself, directly before its maximum and in the young shop', () => {
  const warmUpsOf = (one: Client) => {
    const steps = stepsOf(plan, one);
    return steps.flatMap(({ step, shopName, requests, way }, i) => {
      if (step !== 'warm-up' || requests.length > 1) return [];
      const next = steps[i + 1];
      if (shopName === 'grown') {
        assert.deepEqual(
          [next?.step, next?.way, next?.requests],
          ['alone, maximum', way, requests],
        );
      }
      return [`${requests[0]?.name}, ${shopName}`];
    });
  };
  const inBothShops = (...names: string[]) =>
    ['grown', 'young'].flatMap((shop) => names.map((name) => `${name}, ${shop}`)).sort();
  const withoutShare = ['all orders', 'order by tracking number'];
  assert.deepEqual(warmUpsOf(client).sort(), inBothShops(...withoutShare));
  assert.deepEqual(warmUpsOf(withOtherWay).sort(), inBothShops('category', ...withoutShare));
  assert.deepEqual(warmUpsOf(prepared).sort(), inBothShops(PACKING, ...withoutShare));
  // It leaves both requests out.
  assert.deepEqual(warmUpsOf(faster), []);
});

test('the ways that came later are measured after everything else, and change none of the steps before', () => {
  const option = 'no lookup';
  const withLastWay: Client = {
    ...withOtherWay,
    otherWays: {
      ...withOtherWay.otherWays,
      'add to cart': { role: 'faster option', option, code: 'x.ts' },
    },
  };
  const shown = (steps: readonly PlannedStep[]) =>
    steps.map(
      ({ step, shopName, requests, way, seconds }) =>
        `${step}, ${shopName}, ${requests.map(({ name }) => name)}, ${way?.option}, ${seconds}`,
    );
  assert.deepEqual(
    shown(stepsOf(plan, withLastWay)).sort(),
    shown(stepsOf(plan, withOtherWay)).sort(),
  );
  assert.deepEqual(lastStepsOf(plan, withOtherWay), []);
  const [warmUp, maximum, inYoung, ...others] = shown(lastStepsOf(plan, withLastWay));
  assert.deepEqual(
    [warmUp, maximum, inYoung, ...others.sort()],
    [
      ...['warm-up, grown', 'alone, maximum, grown', 'warm-up, young'],
      ...['alone, little traffic, grown', 'alone, little traffic, young'],
    ].map((step) => `${step}, add to cart, ${option}, 1`),
  );
});

test('another way of a request is measured alone beside the usual one, and a mistake in it takes only its figures', () => {
  const all = measured(withOtherWay, 2);
  const more = all.filter(({ way }) => way.option === 'links counted');
  assert.equal(all.length, measurements.length + 3);
  assert.deepEqual(more.map(({ step, conditions }) => `${step}, ${conditions.shop.name}`).sort(), [
    'alone, little traffic, grown',
    'alone, little traffic, young',
    'alone, maximum, grown',
  ]);
  const wrong = [problem('GET /categories/1?page=1')];
  const without = (askedInOtherWays: boolean) =>
    withoutWrongFigures(withOtherWay, all, { shopName: 'grown', askedInOtherWays }, wrong).filter(
      ({ missing }) => missing?.reason === 'wrong answers',
    );
  assert.deepEqual(
    without(true)
      .map(({ way, step }) => `${way.option}, ${step}`)
      .sort(),
    ['links counted, alone, little traffic', 'links counted, alone, maximum'],
  );
  assert(without(false).length > 2);
  assert(without(false).every(({ way }) => way.role === 'main'));

  // While the other ways are asked, all other requests are asked in the usual way once more.
  const inBothRounds = [false, true].map((askedInOtherWays) =>
    withoutWrongFigures(withOtherWay, all, { shopName: 'grown', askedInOtherWays }, [
      problem('GET /products/1'),
    ]),
  );
  assert(inBothRounds[0]?.some(({ missing }) => missing?.reason === 'wrong answers'));
  assert.deepEqual(inBothRounds[0], inBothRounds[1]);
});

test('the tables show a faster option after the main way, with its limit and CPU time, and only there', () => {
  const file = join(folder, 'options.json');
  const all = [...measurements, ...measured(faster, 3), ...measured(prepared, 2)];
  writeRun(file, { ...run, measurements: all });
  const tables = tablesOf(readRun(file));
  const has = (row: RegExp) => assert.match(tables, new RegExp(`^\\| ${row.source} \\|$`, 'm'));
  has(/checkout, alone, 10 per second \| 4\.0\d, (8\.9|9\.0)\d/);
  has(
    /checkout, alone, 10 per second, young shop \| 4\.\d\d, \S+ → 1\.99, \S+ \| 4\.\d\d, \S+ → 3\.\d\d, \S+/,
  );
  has(
    /whole traffic, maximum, 5 ms to the database \| 1234, app → 1234, app \| 1234, app → 1234, app/,
  );
  has(/whole traffic, maximum, 5 ms to the database \| 4\.00 → 2\.00 \| 4\.00 → 3\.00/);
  assert.match(tables, /with prepared queries sends "next order to pack" as without the option/);
});

test('the next step waits until the server has done its old work, but not for ever', async () => {
  const busy = { inUse: 10, waiting: 3 };
  const idle = { inUse: 0, waiting: 0 };
  const states = [busy, busy, idle, busy, idle, idle, idle, idle, idle, busy];
  let asked = 0;
  const ask = async () => ({ status: 200, body: states[asked++] });
  assert.equal(await waitUntilIdle([{ ask }], { everyMs: 0 }), true);
  assert.equal(asked, 9);
  const other = { ask: async () => ({ status: 200, body: idle }) };
  const always = { ask: async () => ({ status: 200, body: busy }) };
  assert.equal(await waitUntilIdle([always], { seconds: 0.05, everyMs: 5 }), false);
  assert.equal(await waitUntilIdle([other, always], { seconds: 0.05, everyMs: 5 }), false);
});

/** Two kinds of `checkout`, one with 5 queries in a chain and one with 7, and all other requests with one. */
const countedOf = (each: Client): Measurement[] =>
  measured(each, 1)
    .filter(({ step }) => step === 'alone, little traffic')
    .flatMap(({ task, conditions, ...about }) => {
      const record = (longestChain: number, taskSize?: Measurement['conditions']['taskSize']) => ({
        ...{ ...about, task, step: 'counting queries' as const, load: { atOnce: 1 }, seconds: 0 },
        conditions: { ...conditions, ...(taskSize && { taskSize }) },
        figures: {
          queries: {
            request: 'GET /',
            statements: Array.from({ length: longestChain + 1 }, () => {
              return { id: 'a', rowsReturned: 2, bytesReturned: 100, rowsLookedAt: 10 };
            }),
            longestChain,
          },
        },
      });
      return task.name === 'checkout'
        ? [record(5, { name: '1 item', share: 75 }), record(7, { name: '2 items', share: 25 })]
        : [record(1)];
    });

test('the tables show the queries, and divide the mean response time into its parts', () => {
  const file = join(folder, 'queries.json');
  const timed = measured(client, 0.5).map((each) => ({
    ...each,
    ...(each.figures && {
      figures: {
        ...each.figures,
        databaseMsPerRequest: 0.25,
        responseTimes: countsOf([9000, 7000]),
        ...(each.figures.machine && {
          machine: { ...each.figures.machine, measuredRoundTripMs: [1.1, 1.3] as [number, number] },
        }),
      },
    }),
  }));
  const counted = countedOf(client);
  const show = (some: Measurement[]) => {
    writeRun(file, { ...run, measurements: some });
    return tablesOf(readRun(file));
  };
  const tables = show([...counted, ...timed]);
  assert.match(tables, /^Queries of each request, in both shops/m);
  assert.match(tables, /^\| checkout, 1 item \| 6, 5 \|$/m);
  assert.match(tables, /^\| checkout, 2 items, young shop \| 80 → 16, 800 bytes \|$/m);
  // 75% of the checkouts have a chain of 5 and 25% one of 7, so the distance is 5.5 round trips of 1.2 ms.
  assert.match(tables, /^\| checkout \| (7\.9|8\.0)\d = 6\.60 \+ 0\.25 \+ 0\.50 \+ 0\.[56]\d \|$/m);

  const withOneMore = counted.map((each) =>
    each.conditions.shop.name === 'young' && each.task.name === 'category'
      ? { ...each, figures: { queries: { request: 'GET /', statements: [], longestChain: 0 } } }
      : each,
  );
  assert.match(show(withOneMore), /^\| category, young shop \| 0, 0 \|$/m);
  assert.doesNotMatch(show(withOneMore), /Response time/);
});
