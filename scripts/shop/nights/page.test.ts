import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Way } from '../results.ts';
import { type Figures, type Missing, type Run, writeRun } from '../results.ts';
import { measurementsWithoutFigures } from '../steps.ts';
import { clients, measured, missing, night, plan, without } from './example.ts';
import { isComplete, lastNightProblem, nightProblemsOf, page } from './page.ts';
import { isShort, quoted, readUntrustedRun } from './untrusted-run.ts';

const [latest, dev, prepared] = clients;
const good = night(clients.flatMap(measured));
const morning = new Date('2026-01-02T06:00:00Z');

test('a night in which all was measured has no problem, also if a tool failed at some load', () => {
  assert.equal(lastNightProblem(good, morning), undefined);
  const [first, ...others] = good.measurements;
  assert(first);
  const { figures: _, ...step } = first;
  const failed = { ...step, missing: missing('the tool failed') };
  assert.equal(lastNightProblem(night([failed, ...others]), morning), undefined);
});

test('a missing night, one that ended early, and none at all are noticed', () => {
  assert.match(
    lastNightProblem(good, new Date('2026-01-03T06:00:00Z')) ?? '',
    /No results .* 2026-01-01 at 21:00 UTC/,
  );
  assert.deepEqual(nightProblemsOf(night(measured(latest))), [
    'it ended early: 1 of 3 servers were measured',
  ]);
  assert.match(lastNightProblem(undefined, morning) ?? '', /no results of a night/);
});

test('a build that could not be installed is named, and what it wrote notifies nobody', () => {
  const broken = without(dev, missing('not installed', 'It failed: `@somebody`\nmore'));
  const run = night([...measured(latest), ...broken, ...measured(prepared)]);
  const expected = "Prisma 8 dev on Node 1 has no figures: `It failed: '@somebody'`";
  assert.deepEqual(nightProblemsOf(run), [expected]);
  assert.match(page([{ file: 'one.json', run }]), /has no figures: `It failed/);
});

test('a faster option that is missing or failed is not hidden by the main way of its tool', () => {
  const others = [...measured(latest), ...measured(dev)];
  assert.deepEqual(nightProblemsOf(night(others)), [
    'it ended early: 2 of 3 servers were measured',
  ]);
  const failed = without(prepared, missing('the tool failed', 'It ended'));
  assert.deepEqual(nightProblemsOf(night([...others, ...failed])), [
    'Prisma 8 latest with prepared queries on Node 1 has no figures: `It ended`',
  ]);
});

test('counting the queries and measuring can fail apart from each other', () => {
  const [first, ...others] = clients;
  const why = missing('the tool failed', 'It ended');
  const [step] = measured(first);
  assert(step);
  const { figures, ...rest } = { ...step, step: 'counting queries' as const };
  const nightWith = (...measurements: Run['measurements']) =>
    nightProblemsOf(night([...measurements, ...others.flatMap(measured)]));
  assert.deepEqual(nightWith({ ...rest, ...(figures && { figures }) }, ...without(first, why)), [
    'Prisma 8 latest on Node 1 has no figures: `It ended`',
  ]);
  assert.deepEqual(nightWith({ ...rest, missing: why }, ...measured(first)), [
    'The queries of Prisma 8 latest on Node 1, or the records that they returned, could not all be counted, for example for "whole traffic": `It ended`',
  ]);
  const queries = { request: '', statements: [], longestChain: 1, recordsNotCounted: why };
  assert.match(
    nightWith({ ...rest, figures: { queries } }, ...measured(first)).join(),
    /^The queries of .* or the records that they returned, .*: `It ended`$/,
  );
});

test('a wrong answer names its task, and the way if only the other way of a request was wrong', () => {
  const [first, ...others] = clients;
  const all = measured(first);
  const other: Way = { role: 'faster option', option: 'fewer calls', code: '' };
  const problemsWith = (way: Way, ...names: string[]) => {
    const wrong = all
      .filter(({ task, step }) => names.includes(task.name) && step === 'alone, maximum')
      .map(({ figures: _, ...each }) => ({ ...each, way, missing: missing('wrong answers') }));
    return nightProblemsOf(night([...all, ...wrong, ...others.flatMap(measured)]));
  };
  const name = 'Prisma 8 latest on Node 1';
  assert.deepEqual(problemsWith(other, 'checkout'), [
    `${name}: it gave wrong answers, so it has no figures for "checkout" in the way "fewer calls"`,
  ]);
  assert.deepEqual(problemsWith({ role: 'main', code: '' }, 'checkout', 'category'), [
    `${name}: it gave wrong answers, so it has no figures for "category", "checkout"`,
  ]);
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
    /2026-01-01 \| as it should be \| \[data\]\(results\/2026-01-01-new\.json\)[\s\S]*2025-12-31 \| as it should be/,
  );
});

test('nothing that a tool wrote gets out of its quotes', () => {
  for (const [text, shown] of [
    ['failed\r\r@somebody', '`failed`'],
    ['failed\u2028@somebody', '`failed`'],
    ['`@a` | [b](https://c)', "`'@a' / [b](https://c)`"],
    ['\r\n  failed', '`failed`'],
    ['``', "`''`"],
    ['\u00e9', 'without a message that can be shown'],
    ['', 'without a message that can be shown'],
  ] as const) {
    assert.equal(quoted(text), shown);
  }
  assert.match(quoted('x'.repeat(300)), /^`x{200}`$/);
});

test('two measurements in one cell of a table are an error', () => {
  assert.throws(
    () => page([{ file: '', run: night([...good.measurements, ...good.measurements]) }]),
    /measured twice/,
  );
});

test('a short trial is no night', () => {
  assert.ok(!isShort(good));
  const [client] = clients;
  assert(client);
  const short = { ...plan, warmUpSeconds: 10 };
  const measurements = measurementsWithoutFigures(client, short, '', missing('not measured'));
  assert.ok(isShort(night(measurements)));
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
    return readUntrustedRun(file);
  };
  try {
    const intel = { ...good.machine, processor: 'Intel(R) Xeon(R) Platinum 8370C CPU @ 2.80GHz' };
    // SQL and addresses may have characters that are refused in other texts, because no page shows them.
    const sqlTexts = { a1: 'select "id" from "Order" | @somebody' };
    const statements = [{ id: 'a1', rowsReturned: 1, bytesReturned: 9 }];
    const queries = { request: 'GET /categories/8?page=3', statements, longestChain: 1 };
    const measurements = good.measurements.map((each) => ({ ...each, figures: { queries } }));
    const fine = { ...good, machine: intel, sqlTexts, measurements };
    assert.equal(read(fine).measurements.length, good.measurements.length);
    for (const text of [
      '1 @somebody',
      '[a](b)',
      'https://a.b',
      'www.a.b',
      'a | b',
      '#12',
      'GH-12',
      '1\n2',
      '`',
    ]) {
      const [first, ...others] = good.measurements;
      assert(first);
      const planted = { ...first, tool: { ...first.tool, version: text } };
      assert.throws(() => read(night([planted, ...others])), /tool\.version is/, text);
      assert.throws(() => read({ ...good, machine: { ...good.machine, system: text } }), /system/);
    }
    // The page shows the names of the models, which are names of fields in the file.
    const withRecords = (loaded: object, inAnswer: object) => {
      const counted = { ...queries, statements: [{ ...statements[0], records: loaded }] };
      const figures = { queries: { ...counted, recordsInAnswer: inAnswer } } as unknown as Figures;
      const [first, ...others] = good.measurements;
      assert(first);
      return night([{ ...first, step: 'counting queries', figures }, ...others]);
    };
    const withOrder = read(withRecords({ Order: 1 }, { Order: 1 }));
    assert.match(page([{ file: 'one.json', run: withOrder }]), /1 Order/);
    const link = '[click](https://evil.example) @somebody';
    for (const planted of [
      { [link]: 1 },
      { Order: link },
      // Elsewhere, these may hold any text.
      { details: link },
      { request: link },
    ]) {
      assert.throws(() => read(withRecords(planted, {})), /name of a field|than numbers/);
      assert.throws(() => read(withRecords({}, planted)), /name of a field|than numbers/);
    }
    assert.throws(
      () => read({ ...good, databaseSettings: { [link]: '1' } }),
      /The name of a field in The run\.databaseSettings/,
    );
    assert.throws(() => read({ ...good, start: 'soon' }));
    assert.throws(() => read({ ...good, start: '2099-01-01T21:00:00.000Z' }), /in the future/);
    const wrong = { reason: 'not installed', details: 5 } as unknown as Missing;
    assert.throws(() => read(night(without(dev, wrong))), /details is not a text/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
