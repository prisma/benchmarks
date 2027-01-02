import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isSingleCall,
  type Measurement,
  type Run,
  STOPPED_WHILE_BUSY,
  type Way,
} from '../results.ts';
import { measurementsWithoutFigures } from '../steps.ts';
import { clients, measured, missing, night, plan, without } from './example.ts';
import { isComplete, lastNightProblem, nightProblemsOf, page } from './page.ts';
import { isShort } from './untrusted-run.ts';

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
  const stopped = { ...good, isUnfinished: true };
  assert.ok(!isComplete(stopped));
  assert.match(nightProblemsOf(stopped).join(), /^it ended early: every server was measured, but/);
  assert.match(lastNightProblem(undefined, morning) ?? '', /no results of a night/);
});

test('a build that could not be installed is named, and what it wrote is not shown', () => {
  const broken = without(dev, missing('not installed', 'It failed: `@somebody`\nmore'));
  const run = night([...measured(latest), ...broken, ...measured(prepared)]);
  const expected = `${dev?.name} has no figures, because it could not be installed`;
  assert.deepEqual(nightProblemsOf(run), [expected]);
  const text = `${page([{ file: 'one.json', run }])}${lastNightProblem(run, morning)}`;
  assert.match(text, /could not be installed/);
  assert.doesNotMatch(text, /somebody|It failed/);
});

test('a faster option that is missing or failed is not hidden by the main way of its tool', () => {
  const others = [...measured(latest), ...measured(dev)];
  assert.deepEqual(nightProblemsOf(night(others)), [
    'it ended early: 2 of 3 servers were measured',
  ]);
  const failed = without(prepared, missing('the tool failed', 'It ended'));
  assert.deepEqual(nightProblemsOf(night([...others, ...failed])), [
    `${prepared?.name} has no figures, because it failed`,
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
    `${first?.name} has no figures, because it failed`,
  ]);
  assert.deepEqual(nightWith({ ...rest, missing: why }, ...measured(first)), [
    `The queries of ${first?.name}, or the records that they returned, could not all be counted, for example for "whole traffic"`,
  ]);
  const queries = { request: '', statements: [], longestChain: 1, recordsNotCounted: why };
  assert.match(
    nightWith({ ...rest, figures: { queries } }, ...measured(first)).join(),
    /^The queries of .* or the records that they returned, .*for "whole traffic"$/,
  );
});

test('a night in which a server was stopped while it was busy is not complete', () => {
  const [first, ...others] = clients;
  const isLost = ({ task, step }: Measurement) =>
    task.name === 'checkout' && step === 'alone, maximum';
  const lost = without(first, missing('not measured', STOPPED_WHILE_BUSY)).filter(isLost);
  const rest = measured(first).filter((each) => !isLost(each));
  const run = night([...rest, ...lost, ...others.flatMap(measured)]);
  assert.equal(lost.length, 1);
  assert.deepEqual(nightProblemsOf(run), [
    `${first?.name} was still busy with old requests after a minute, so its server was stopped. It has no figures for what was left of "checkout"`,
  ]);
  const withoutAny = without(first, missing('not measured', STOPPED_WHILE_BUSY));
  const calls = measured(first).filter(isSingleCall);
  const ofServer = withoutAny.filter((each) => !isSingleCall(each));
  assert.deepEqual(nightProblemsOf(night([...ofServer, ...calls, ...others.flatMap(measured)])), [
    `${first?.name} has no figures, because its server was still busy with old requests after a minute, so it was stopped`,
  ]);
});

test('the single calls of a tool do not hide that its server failed, nor does the server hide them', () => {
  const [first, ...others] = clients;
  const why = missing('the tool failed', 'It ended');
  const problemsIf = (fails: (each: Measurement) => boolean) =>
    nightProblemsOf(
      night([
        ...measured(first).filter((each) => !fails(each)),
        ...without(first, why).filter(fails),
        ...others.flatMap(measured),
      ]),
    );
  assert.deepEqual(
    problemsIf((each) => !isSingleCall(each)),
    [`${first?.name} has no figures, because it failed`],
  );
  assert.deepEqual(problemsIf(isSingleCall), [
    `The single calls of ${first?.name} have no figures, because it failed`,
  ]);
  const deadServer = without(first, why).filter((each) => !isSingleCall(each));
  const problemsWith = (calls: Measurement[]) =>
    nightProblemsOf(night([...deadServer, ...calls, ...others.flatMap(measured)]));
  const wrong = without(first, missing('wrong answers')).filter(isSingleCall);
  assert.deepEqual(problemsWith(wrong), [
    `${first?.name} has no figures, because it failed`,
    `The single calls of ${first?.name} have no figures, because it gave wrong answers`,
  ]);
  const isOfOneKind = ({ task }: Measurement) => task.name === 'read 1 customer';
  const right = measured(first).filter((each) => isSingleCall(each) && !isOfOneKind(each));
  assert.deepEqual(problemsWith([...wrong.filter(isOfOneKind), ...right]), [
    `${first?.name} has no figures, because it failed`,
    `${first?.name}: it gave wrong answers, so it has no figures for "read 1 customer"`,
  ]);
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
  const name = first?.name;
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
    /2026-01-01 \| complete \| \[data\]\(results\/2026-01-01-new\.json\)[\s\S]*2025-12-31 \| complete/,
  );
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
