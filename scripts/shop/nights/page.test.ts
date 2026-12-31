import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Client } from '../clients.ts';
import { YOUNG } from '../database.ts';
import type { Measurement, Missing, Run } from '../results.ts';
import { WARM_UP_SECONDS, writeRun } from '../results.ts';
import { measurementsWithoutFigures } from '../steps.ts';
import { isFull, readNight } from './night.ts';
import { isComplete, page, problemsOf, problemToday } from './page.ts';

const plan = {
  size: { ...YOUNG, openCarts: 1, cartsToCheckOut: 1, openOrders: 1 },
  ...{ warmUpSeconds: WARM_UP_SECONDS, maximumSeconds: 1, trafficSeconds: 1, aloneSeconds: 1 },
};
const clients: Client[] = ['latest', 'dev'].map((build) => ({
  name: `Prisma ${build} on Node 1`,
  tool: { name: 'Prisma 8', version: build, build, code: '', packages: [] },
  runtime: 'Node 1',
  command: [],
}));
const missing = (reason: Missing['reason'], details = ''): Missing => ({ reason, details });
const without = (client: Client | undefined, why: Missing) =>
  client ? measurementsWithoutFigures(client, plan, 'PostgreSQL 1', why) : [];
const measured = (client: Client | undefined): Measurement[] =>
  without(client, missing('not measured')).map(({ missing: _, ...each }) => ({
    ...{ ...each, figures: { perSecond: 1 } },
  }));
const night = (measurements: Measurement[], start = '2026-01-01T21:00:00.000Z'): Run => ({
  ...{ format: 1, id: '', start, benchmarkCommit: '', databaseSettings: {}, packages: {} },
  machine: { processor: '', cores: 4, memoryGb: 12, system: '' },
  clientOrder: clients.map(({ name }) => name),
  measurements,
});
const [latest, dev] = clients;
const good = night([...measured(latest), ...measured(dev)]);
const morning = new Date('2026-01-02T06:00:00Z');

test('a night in which all was measured has no problem, also if a tool failed at some load', () => {
  assert.equal(problemToday(good, morning), undefined);
  const [first, ...others] = good.measurements;
  assert(first);
  const { figures: _, ...step } = first;
  const failed = { ...step, missing: missing('the tool failed') };
  assert.equal(problemToday(night([failed, ...others]), morning), undefined);
});

test('a missing night, one that ended early, and none at all are noticed', () => {
  assert.match(
    problemToday(good, new Date('2026-01-03T06:00:00Z')) ?? '',
    /No results .* 2026-01-01 at 21:00 UTC/,
  );
  assert.deepEqual(problemsOf(night(measured(latest))), ['it ended after 1 of 2 servers']);
  assert.match(problemToday(undefined, morning) ?? '', /no night/);
});

test('a build that could not be installed is named, and what it wrote notifies nobody', () => {
  const broken = without(dev, missing('not installed', 'It failed: `@somebody`\nmore'));
  const run = night([...measured(latest), ...broken]);
  const expected = "Prisma 8 dev on Node 1 has no figures: `It failed: '@somebody'`";
  assert.deepEqual(problemsOf(run), [expected]);
  assert.match(page([{ file: 'one.json', run }]), /has no figures: `It failed/);
});

test('the page shows the last night, and links to all', () => {
  const older = night(good.measurements, '2025-12-31T21:00:00.000Z');
  const text = page([
    { file: '2026-01-01-new.json', run: good },
    { file: '2025-12-31-old.json', run: older },
    { file: '2025-12-30-older.json' },
  ]);
  assert.match(text, /not to be cited/);
  assert.match(text, /2025-12-30 \| in an older format/);
  assert.match(
    text,
    /2026-01-01 \| complete \| \[data\]\(results\/2026-01-01-new\.json\)[\s\S]*2025-12-31 \| complete/,
  );
});

test('a short trial is no night', () => {
  assert.ok(isFull(good));
  const [client] = clients;
  assert(client);
  const short = { ...plan, warmUpSeconds: 10 };
  const measurements = measurementsWithoutFigures(client, short, '', missing('not measured'));
  assert.ok(!isFull(night(measurements)));
});

test('two builds count as two, also if their versions are the same or not known', () => {
  const same = clients.map((client) => ({
    ...client,
    tool: { ...client.tool, version: 'unknown' },
  }));
  assert.ok(isComplete(night(same.flatMap(measured))));
});

test('a file with a link, a mention or a table where a version should stand is refused', () => {
  const folder = mkdtempSync(join(tmpdir(), 'nights-'));
  const file = join(folder, 'night.json');
  const read = (run: Run) => {
    writeRun(file, run);
    return readNight(file);
  };
  try {
    const intel = { ...good.machine, processor: 'Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz' };
    assert.equal(read({ ...good, machine: intel }).measurements.length, good.measurements.length);
    for (const text of [
      '1 @somebody',
      '[a](b)',
      'https://a.b',
      'www.a.b',
      'a | b',
      '#12',
      '1\n2',
      '`',
    ]) {
      const [first, ...others] = good.measurements;
      assert(first);
      const planted = { ...first, tool: { ...first.tool, version: text } };
      assert.throws(() => read(night([planted, ...others])), /tool\.version has characters/, text);
      assert.throws(() => read({ ...good, machine: { ...good.machine, system: text } }), /system/);
    }
    assert.throws(() => read({ ...good, start: 'soon' }));
    assert.throws(() => read({ ...good, start: '2099-01-01T21:00:00.000Z' }), /in the future/);
    const wrong = { reason: 'not installed', details: 5 } as unknown as Missing;
    assert.throws(() => read(night(without(dev, wrong))), /details is not a text/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
