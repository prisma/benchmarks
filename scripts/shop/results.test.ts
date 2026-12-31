import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { Problem } from './answers.ts';
import { type Client, ToolFailed } from './clients.ts';
import { countsOf } from './counts.ts';
import { GROWN, YOUNG } from './database.ts';
import { type Run, readRun, writeRun } from './results.ts';
import {
  cpuOverTimeOf,
  measurementsWithoutFigures,
  missingAfter,
  missingForKind,
  requireFewFailed,
  stepsOf,
  withoutWrongFigures,
} from './steps.ts';
import { bottleneckOf, tablesOf } from './tables.ts';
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
  ...{ warmUpSeconds: 1, youngWarmUpSeconds: 1, maximumSeconds: 1, trafficSeconds: 1 },
  aloneSeconds: 1,
};
/** As if every step had been measured, with a median of `ms`. */
const measured = (one: Client, ms: number) =>
  measurementsWithoutFigures(one, plan, 'PostgreSQL 1.0', {
    reason: 'the test failed',
    details: '',
  }).map(({ missing: _, ...each }) => ({
    ...each,
    figures: {
      perSecond: 1234,
      responseTimes: countsOf([...Array(150).fill(ms * 1000), ...Array(50).fill(9000)]),
    },
  }));
const measurements = measured(client, 4);
const run: Omit<Run, 'format'> = {
  id: 'one',
  start: '2026-12-31T00:00:00.000Z',
  benchmarkCommit: 'abc',
  machine: { processor: 'x', cores: 4, memoryGb: 12, system: 'Linux' },
  databaseSettings: {},
  clientOrder: [client.name],
  packages: {},
  measurements,
};

test('a run is read back as it was written, and its tables follow from the file alone', () => {
  const file = join(folder, 'new/run.json');
  writeRun(file, run);
  assert.deepEqual(readRun(file), { format: 1, ...run });
  const row = /^\| checkout, alone, 10 per second \| 4\.0\d, (8\.9|9\.0)\d \|$/m;
  assert.match(tablesOf(readRun(file)), row);
});

test('a file of another form is refused, and so is a measurement without figures or a reason', () => {
  const file = join(folder, 'run.json');
  writeRun(file, run);
  writeFileSync(file, readFileSync(file, 'utf8').replace('"format": 1', '"format": 2'));
  assert.throws(() => readRun(file), /has format 2/);
  const [first] = measurements;
  assert(first);
  const { figures: _, ...without } = first;
  writeRun(file, { ...run, measurements: [without] });
  assert.throws(() => readRun(file), /a reason why/);
});

const problem = (answerName: string, reason: Problem['reason'] = 'wrong answers'): Problem => ({
  ...{ answerName, reason, details: `${answerName}: details` },
});
const inGrown = measurements.filter(({ conditions }) => conditions.shop.name === 'grown');
/** For each task, the reason why it has no figures. */
const reasonsAfter = (...problems: Problem[]) =>
  Object.fromEntries(
    withoutWrongFigures(inGrown, 'grown', problems).map(({ task, missing }) => [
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
    ...{ busyCores: { server, database, loadGenerator: 0.1 }, stolenCores: 0 },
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
  assert.equal(requireFewFailed({ ...sent, failedKinds: [] }), undefined);
  const few = { ...sent, failedKinds: Array(10).fill(0) };
  assert.deepEqual(requireFewFailed(few), { failed: 10, sent: 1099, firstFailure: 'no answer' });
  assert.equal(requireFewFailed(few, 1), undefined);
  assert.throws(
    () => requireFewFailed({ ...sent, failedKinds: Array(12).fill(0) }),
    (error) => {
      // All that failed are of kind 0. Kind 1 has no figures either, but its own count.
      assert.deepEqual(missingAfter(error).failedRequests, {
        failed: 12,
        sent: 1101,
        firstFailure: 'no answer',
      });
      assert.deepEqual(missingForKind(error, 1).failedRequests, {
        failed: 0,
        sent: 99,
        firstFailure: 'no answer',
      });
      return error instanceof ToolFailed;
    },
  );
  // Few of all, and too many of the kind that failed.
  assert.throws(
    () => requireFewFailed({ ...sent, failedKinds: [1, 1] }, 1),
    /2 of 101 requests failed/,
  );
});

test('a tool that could not be measured has the conditions of one that was, so that its failure is found', () => {
  for (const { conditions } of measurements) assert.equal(conditions.database, 'PostgreSQL 1.0');
});

test('a wrong answer of one shop takes no figures from the other', () => {
  const after = withoutWrongFigures(measurements, 'young', [problem('GET /products/499')]);
  const wrong = after.filter(({ missing }) => missing);
  assert.deepEqual(
    wrong.map(({ task, conditions }) => [task.name, conditions.shop.name]),
    [['product page', 'young']],
  );
});

const faster: Client = {
  ...client,
  way: { role: 'faster option', option: 'relationJoins', code: 'calls.ts' },
  onlyRequests: ['checkout', 'my orders'],
};

test('a faster option has the maximum of the whole traffic, and its requests alone in both shops', () => {
  const alone = stepsOf(plan, faster).filter(({ step }) => step.startsWith('alone'));
  const names = alone.map(({ step, shop, requests }) => `${step}, ${shop}, ${requests[0]?.name}`);
  assert.deepEqual(
    names.sort(),
    ['checkout', 'my orders']
      .flatMap((name) => [
        `alone, little traffic, grown, ${name}`,
        `alone, little traffic, young, ${name}`,
        `alone, maximum, grown, ${name}`,
      ])
      .sort(),
  );
  const others = stepsOf(plan, faster).filter(({ step }) => !step.startsWith('alone'));
  assert.deepEqual(
    others.map(({ step, shop, roundTripMs }) => `${step}, ${shop}, ${roundTripMs} ms`),
    [
      'warm-up, grown, 1 ms',
      'whole traffic, maximum, grown, 1 ms',
      'whole traffic, maximum, grown, 5 ms',
      'warm-up, young, 1 ms',
    ],
  );
});

test('the tables show a faster option after the main way, and only there', () => {
  const file = join(folder, 'options.json');
  writeRun(file, { ...run, measurements: [...measurements, ...measured(faster, 3)] });
  const tables = tablesOf(readRun(file));
  assert.match(tables, /^\| checkout, alone, 10 per second, young shop \| 4\.\d\d → 3\.\d\d \|$/m);
  assert.match(tables, /^\| whole traffic, maximum, 5 ms to the database \| \d+ → \d+ \|$/m);
  assert.match(tables, /^\| checkout, alone, 10 per second \| 4\.0\d, (8\.9|9\.0)\d \|$/m);
});
