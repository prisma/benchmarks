import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { Problem } from './answers.ts';
import { type Client, ToolFailed } from './clients.ts';
import { countsOf } from './counts.ts';
import { type Run, readRun, writeRun } from './results.ts';
import {
  courseOf,
  failedOf,
  measuredNothing,
  missingAfter,
  missingForKind,
  withoutProblems,
} from './steps.ts';
import { limitOf, tablesOf } from './tables.ts';

const folder = mkdtempSync(join(tmpdir(), 'results-'));
after(() => rmSync(folder, { recursive: true }));

const client: Client = {
  name: 'pg 1.0.0 on Node 1',
  tool: { name: 'pg', version: '1.0.0', code: 'calls.ts', packages: ['pg@1.0.0'] },
  runtime: 'Node 1',
  command: [],
};
const plan = { customers: 5000, carts: 1, warmUp: 1, maximum: 1, traffic: 1, alone: 1 };
/** As if every step had been measured. */
const measurements = measuredNothing(client, plan, { reason: 'the test failed', details: '' }).map(
  ({ missing: _, ...each }) => ({
    ...each,
    figures: {
      perSecond: 1234,
      responseTimes: countsOf([...Array(150).fill(4000), ...Array(50).fill(9000)]),
    },
  }),
);
const run: Omit<Run, 'form'> = {
  id: 'one',
  start: '2026-12-31T00:00:00.000Z',
  benchmark: 'abc',
  machine: { processor: 'x', cores: 4, memoryGb: 12, system: 'Linux' },
  databaseSettings: {},
  order: [client.name],
  packages: {},
  measurements,
};

test('a run is read back as it was written, and its tables follow from the file alone', () => {
  const file = join(folder, 'new/run.json');
  writeRun(file, run);
  assert.deepEqual(readRun(file), { form: 1, ...run });
  const row = /^\| checkout, alone, 10 per second \| 4\.0\d, (8\.9|9\.0)\d \|$/m;
  assert.match(tablesOf(readRun(file)), row);
});

test('a file of another form is refused, and so is a measurement without figures or a reason', () => {
  const file = join(folder, 'run.json');
  writeRun(file, run);
  writeFileSync(file, readFileSync(file, 'utf8').replace('"form": 1', '"form": 2'));
  assert.throws(() => readRun(file), /form 2/);
  const [first] = measurements;
  assert(first);
  const { figures: _, ...without } = first;
  writeRun(file, { ...run, measurements: [without] });
  assert.throws(() => readRun(file), /a reason for none/);
});

const problem = (question: string, reason: Problem['reason'] = 'wrong answers'): Problem => ({
  ...{ question, reason, details: `${question}: details` },
});
/** For each task, the reason why it has no figures. */
const reasonsAfter = (...problems: Problem[]) =>
  Object.fromEntries(
    withoutProblems(measurements, problems).map(({ task, missing }) => [
      task.name,
      missing?.reason,
    ]),
  );

test('a problem takes the figures only from its request and from the whole traffic', () => {
  const none = {
    ...{ 'whole traffic': undefined, 'product page': undefined },
    ...{ 'customer list': undefined, checkout: undefined },
  };
  const wrong = 'wrong answers';
  assert.deepEqual(reasonsAfter(), none);
  assert.deepEqual(reasonsAfter(problem('GET /products/499')), {
    ...{ ...none, 'whole traffic': wrong, 'product page': wrong },
  });
  assert.deepEqual(reasonsAfter(problem('stored orders')), {
    ...{ ...none, 'whole traffic': wrong, checkout: wrong },
  });
  assert.deepEqual(Object.values(reasonsAfter(problem('something else'))), Array(4).fill(wrong));
});

test('a request that was not answered is a failure, also if it left wrong rows behind', () => {
  const reasons = reasonsAfter(
    problem('stored orders'),
    problem('POST /checkout/1', 'the tool failed'),
    problem('GET /products/1'),
  );
  assert.equal(reasons['checkout'], 'the tool failed');
  assert.equal(reasons['product page'], 'wrong answers');
  assert.equal(reasons['customer list'], undefined);
});

test('only an error that says so blames the tool', () => {
  assert.equal(missingAfter(new ToolFailed('It ended')).reason, 'the tool failed');
  assert.equal(missingAfter(new Error('No space for a copy')).reason, 'the test failed');
});

test('the course of the CPU time counts the answers between two readings', () => {
  const start = 1_000_000;
  const readings = [0, 5000, 10_000].map((at, i) => ({ at: start + at, server: i * 100 }));
  const end = [...Array(50).fill(1_000_000), ...Array(100).fill(6_000_000)];
  assert.deepEqual(courseOf(readings, { start, end }), [
    { second: 5, cpuMs: 2 },
    { second: 10, cpuMs: 1 },
  ]);
});

test('the limit is the app, then the database, then the connections, and otherwise not known', () => {
  const machine = (serverCores: number, databaseCores: number, allInUse: number) => ({
    ...{
      serverCores,
      databaseCores,
      senderCores: 0.1,
      stolenCores: 0,
      roundTripMs: [1, 1] as [number, number],
    },
    connections: { asked: 100, inUse: 10, allInUse, waiting: allInUse },
  });
  assert.equal(limitOf(machine(0.96, 1.9, 100)), 'app');
  assert.equal(limitOf(machine(0.9, 1.7, 100)), 'database');
  assert.equal(limitOf(machine(0.9, 1.69, 100)), 'connections');
  assert.equal(limitOf(machine(0.9, 1.69, 50)), 'not known');
});

test('up to 1% of failed requests are stored beside the figures, and more are a failure of the tool', () => {
  const sent = { kind: [...Array(990).fill(0), ...Array(99).fill(1)], firstFailure: 'no answer' };
  assert.equal(failedOf({ ...sent, failed: [] }), undefined);
  const few = { ...sent, failed: Array(10).fill(0) };
  assert.deepEqual(failedOf(few), { requests: 10, of: 1099, why: 'no answer' });
  assert.equal(failedOf(few, 1), undefined);
  assert.throws(
    () => failedOf({ ...sent, failed: Array(12).fill(0) }),
    (error) => {
      // The whole traffic failed, and the other request is told apart from the one that did it.
      assert.deepEqual(missingAfter(error).failed, { requests: 12, of: 1101, why: 'no answer' });
      assert.deepEqual(missingForKind(error, 1).failed, { requests: 0, of: 99, why: 'no answer' });
      return error instanceof ToolFailed;
    },
  );
  // Few of all, and too many of the kind that failed.
  assert.throws(() => failedOf({ ...sent, failed: [1, 1] }, 1), /2 of 101 requests failed/);
});
