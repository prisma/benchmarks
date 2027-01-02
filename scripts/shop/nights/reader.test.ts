import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { KINDS, type KindName, shownCall } from '../../../shop/caller.ts';
import { POSTGRES_SETTINGS } from '../postgres-settings.ts';
import { plainTextOf, type Run, readRun } from '../results.ts';
import { clients, measured, missing, night, without } from './example.ts';
import { lastNightProblem, page } from './page.ts';
import { readUntrustedRun, requireNoLinks } from './untrusted-run.ts';

/** A real run, cut to a few steps of two servers. A failure and records that could not be counted were added. */
const REAL = readFileSync(join(import.meta.dirname, 'real-run.json'), 'utf8');
const folder = mkdtempSync(join(tmpdir(), 'nights-'));
after(() => rmSync(folder, { recursive: true }));

const fileOf = (content: string): string => {
  const file = join(folder, 'night.json');
  writeFileSync(file, content);
  return file;
};
const read = (content: string): Run => readUntrustedRun(fileOf(content));
/** All that a run brings to the public. */
const shownOf = (run: Run) =>
  `${page([{ file: 'one.json', run }])}\n${lastNightProblem(run, new Date(run.start))}`;

type Place = readonly (string | number)[];
/** Every place in a file, a list counting only with its first and last element. */
function placesIn(value: unknown, place: Place = []): Place[] {
  if (typeof value !== 'object' || value === null) return [place];
  const all = Object.entries(value).map(
    ([name, each]) => [Array.isArray(value) ? Number(name) : name, each] as const,
  );
  return [place, ...all.flatMap(([name, each]) => placesIn(each, [...place, name]))];
}
/** One place for each kind of field. */
const kindsOf = (places: readonly Place[]) => [
  ...new Map(
    places.map((place) => [
      place.map((each) => (typeof each === 'number' ? '#' : each)).join('.'),
      place,
    ]),
  ).values(),
];
function valueAt(root: unknown, place: Place): unknown {
  return place.reduce((at, name) => (at as Record<string | number, unknown>)[name], root);
}
/** The file with something else at some places. `JSON.parse` makes the copy. */
function withAt(places: readonly Place[], valueFor: (i: number) => unknown): string {
  const copy = JSON.parse(REAL);
  for (const [i, place] of places.entries()) {
    const name = place.at(-1);
    if (name === undefined) return JSON.stringify(valueFor(i));
    (valueAt(copy, place.slice(0, -1)) as Record<string | number, unknown>)[name] = valueFor(i);
  }
  return JSON.stringify(copy);
}

/** The file is refused, or nothing of what was planted is shown. An accepted file must not break the page either. */
function requireHarmless(content: string, what: string): 'refused' | 'read' {
  let run: Run;
  try {
    run = read(content);
  } catch {
    return 'refused';
  }
  assert.doesNotMatch(shownOf(run), /planted|evil|somebody|\[object|undefined|native code/i, what);
  return 'read';
}

const root = JSON.parse(REAL);
const places = placesIn(root);
const kinds = kindsOf(places);

const asWritten = (run: Run) => JSON.parse(JSON.stringify(run));

test('a real file is read as it is', () => {
  assert.match(REAL, /\\n/);
  assert.deepEqual(asWritten(read(REAL)), JSON.parse(REAL));
  assert.match(shownOf(read(REAL)), /Prisma 7 7\.10\.1/);
});

test('each kind of call without a server is read by the name that the counting gives it', () => {
  const request = places.find((place) => place.at(-1) === 'request');
  assert(request);
  for (const name of Object.keys(KINDS) as KindName[]) {
    const call = shownCall(name, 12, { customers: 10_000, products: 5000 });
    assert.equal(valueAt(read(withAt([request], () => call)), request), call);
  }
});

test('whatever stands at a place of a real file, nothing of it is shown', () => {
  const link = 'https://evil.example/planted';
  const values = [
    ...[link, `[planted](${link})`, '@somebody', `<img src=${link}>`, 'planted | planted'],
    ...['a harmless sentence that was planted', '1\nplanted', '\u202eplanted', '#12 planted'],
    ...['constructor', '__proto__', 'toString', ''],
    ...[{ details: link }, { request: link }, { [link]: 1 }, { Order: link }, { planted: 1 }],
    ...[[link], [[link, link]], [], {}, null, true, -1],
  ];
  const readAt = new Set<string>();
  for (const place of kinds) {
    for (const value of values) {
      const what = `${JSON.stringify(value)} at ${place.join('.')}`;
      const result = requireHarmless(
        withAt([place], () => value),
        what,
      );
      if (result === 'read' && typeof value === 'string' && value !== '')
        readAt.add(String(place.at(-1)));
    }
  }
  // These are the only fields that may hold any text, besides the SQL, which has its id as name.
  assert.deepEqual([...readAt].filter((name) => !/^[0-9a-f]{12}$/.test(name)).sort(), [
    'details',
    'firstFailure',
    'processor',
    'system',
  ]);
});

test('a night with an unreleased build, one that could not be installed, and Podman is read', () => {
  const [latest, dev] = clients;
  const commit = 'a'.repeat(40);
  const unknown = { version: 'unknown', commit: 'unknown' };
  const notInstalled = without(dev, missing('not installed', 'npm\n\tfailed')).map((each) => ({
    ...each,
    tool: { ...each.tool, ...unknown },
  }));
  const good = measured(dev).map((each) => ({ ...each, tool: { ...each.tool, commit } }));
  for (const ofDev of [good, notInstalled]) {
    const run = {
      ...night([...measured(latest), ...ofDev]),
      databaseSettings: POSTGRES_SETTINGS,
      packages: { 'Prisma 8 8.1.0-dev.51 (dev)': ['@prisma/orm@8.1.0-dev.51', 'pg@8.23.1'] },
      clientOrder: [
        'Prisma 8 8.0.1 (latest) on Node 24.0.0',
        'Prisma 8 unknown (dev) on Bun 1.5.0',
      ],
    };
    assert.deepEqual(asWritten(read(JSON.stringify(run))), asWritten(run));
  }
  assert.match(
    shownOf(read(JSON.stringify(night([...measured(latest), ...notInstalled])))),
    /Prisma 8 unknown \(dev\) on Node 24\.0\.0 has no figures, because it could not be installed/,
  );
});

test('a run without servers or measurements is refused, and so is an unknown setting', () => {
  for (const [place, value] of [
    [['clientOrder'], []],
    [['measurements'], []],
    [['databaseSettings', 'www.evil.example'], 'on'],
  ] as const) {
    assert.throws(() => read(withAt([place], () => value)), /should be/, place.join('.'));
  }
});

test('a text by others keeps its lines, ends with a mark if it was cut, and cannot get into ours', () => {
  const sql = Object.keys(JSON.parse(REAL).sqlTexts)[0] ?? '';
  const readSql = (text: string) => {
    const found = read(withAt([['sqlTexts', sql]], () => text)).sqlTexts?.[sql];
    assert(found);
    return found;
  };
  const text = 'select 1 -- one\n\tfrom x';
  assert.equal(plainTextOf(readSql(text)), text);
  assert.equal(plainTextOf(readSql('a\u001b\u202eb')), 'a  b');
  const cut = plainTextOf(readSql('x'.repeat(20_001)));
  assert.equal(cut.length, 20_000);
  assert.match(cut, /x \[cut off here\]$/);
  for (const each of [
    readSql(text),
    read(REAL).machine.processor,
    readRun(fileOf(REAL)).machine.system,
  ]) {
    assert.throws(() => [each].join(), /must not become a part of ours/);
    assert.throws(() => String(each), /must not become a part of ours/);
  }
});

test('how long a write of the log took is read, and a text in its place is refused', () => {
  const withLog = (minWalWriteMs: unknown, measuredCommitMs: unknown) => {
    const run = JSON.parse(REAL);
    run.measuredCommitMs = measuredCommitMs;
    run.measurements[0].conditions.minWalWriteMs = minWalWriteMs;
    return read(JSON.stringify(run));
  };
  const run = withLog(1, 1.15);
  assert.deepEqual(
    [run.measurements[0]?.conditions.minWalWriteMs, run.measuredCommitMs],
    [1, 1.15],
  );
  assert.throws(() => withLog('1', 1.15), /minWalWriteMs/);
  assert.throws(() => withLog(1, 'PLANTED'), /measuredCommitMs/);
});

test('a field that nobody knows is refused in every object', () => {
  const objects = kinds.filter((place) => {
    const value = valueAt(root, place);
    return typeof value === 'object' && !Array.isArray(value);
  });
  assert.ok(objects.length > 20);
  for (const place of objects) {
    for (const name of ['planted', 'constructor', '[planted](https://evil.example)']) {
      const content = withAt([[...place, name]], () => 1);
      assert.equal(requireHarmless(content, place.join('.')), 'refused', place.join('.'));
    }
  }
});

test('texts that only together make a link are refused', () => {
  const pieces = ['https:', '/', '/evil.example/planted'];
  const pieceAt = (i: number) => pieces[i % pieces.length];
  for (const type of ['number', 'string']) {
    const all = places.filter((place) => place.length > 1 && typeof valueAt(root, place) === type);
    assert.equal(requireHarmless(withAt(all, pieceAt), type), 'refused');
  }
  // The same field of all statements, as the sums of a table join them.
  const statements = places.filter(
    (place) => place.at(-2) !== undefined && place.includes('statements'),
  );
  for (const name of ['rowsReturned', 'bytesReturned', 'rowsLookedAt', 'id']) {
    const same = statements.filter((place) => place.at(-1) === name);
    assert.ok(same.length >= 3);
    assert.equal(requireHarmless(withAt(same, pieceAt), name), 'refused');
  }
});

test('the finished text is refused if it could make a link, whatever the reader let through', () => {
  const run = read(REAL);
  for (const text of [
    ...['https://a.b', 'www.a.b', '[a](b)', '@somebody', 'a@b.c', '<b>', '#12', 'GH-12', 'a\\b'],
    ...['d8c1fe211a746d1b6f3bbcb7929d315f370b9718', 'd8c1fe2', 'mailto:a', 'caf\u00e9', '\u202e'],
  ]) {
    assert.throws(() => requireNoLinks(`| 1 | ${text} |`), /could make a link/, text);
    const [first, ...others] = run.measurements;
    assert(first);
    const planted = { ...first, tool: { ...first.tool, version: text } };
    const bad = { ...run, measurements: [planted, ...others] };
    assert.throws(() => page([{ file: 'one.json', run: bad }]), /could make a link/, text);
    assert.throws(() => lastNightProblem(bad, new Date(run.start)), /could make a link/, text);
  }
});

test('a run from the future, and one whose times are none, are refused', () => {
  for (const start of [
    '2099-01-01T21:00:00.000Z',
    'soon',
    '2026-01-01',
    '2026-02-30T21:00:00.000Z',
  ]) {
    assert.throws(() => read(withAt([['start']], () => start)), /start/, start);
  }
});
