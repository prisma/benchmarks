import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { Client } from './clients.ts';
import { countsOf } from './counts.ts';
import { type Run, readRun, writeRun } from './results.ts';
import { courseOf, measuredNothing, withoutWrongAnswers } from './steps.ts';
import { tablesOf } from './tables.ts';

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
const measurements = measuredNothing(client, plan, '').map(({ missing: _, ...each }) => ({
  ...each,
  figures: { perSecond: 1234, responseTimes: countsOf([4000, 4000, 9000]) },
}));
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

const namesWithFigures = (problems: string[]) => [
  ...new Set(
    withoutWrongAnswers(measurements, problems)
      .filter(({ figures }) => figures !== undefined)
      .map(({ task }) => task.name),
  ),
];

test('a wrong answer takes the figures from its request and from the whole traffic', () => {
  assert.equal(namesWithFigures([]).length, 4);
  const wrong = ['GET /products/499\n    expected: {}\n    answered: {}'];
  assert.deepEqual(namesWithFigures(wrong).sort(), ['checkout', 'customer list']);
  assert.deepEqual(namesWithFigures(['stored orders']).sort(), ['customer list', 'product page']);
  assert.deepEqual(namesWithFigures(['something else']), []);
  const [first] = withoutWrongAnswers(measurements, wrong);
  assert.deepEqual(first?.missing, { reason: 'wrong answers', details: wrong[0] });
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
