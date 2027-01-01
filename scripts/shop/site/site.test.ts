import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { root } from '../../builds.ts';
import { foreignText, sqlIdOf, type Way } from '../results.ts';
import { cutCode } from './code.ts';
import { nightOf, PLANTED } from './made-nights.ts';
import { oneForEachDay, readNights } from './nights.ts';
import { datesOfBuilds, gitFiles, readSql } from './sources.ts';
import { addressFrom, newestAddressOf, PAGES, textOfAddress, viewsOf } from './views.ts';

const HEAD = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim();

const inFolder = (use: (folder: string) => void) => {
  const folder = mkdtempSync(join(tmpdir(), 'shop-answers-'));
  try {
    use(folder);
  } finally {
    rmSync(folder, { recursive: true });
  }
};

test('each address leads back to itself, and unknown ones are refused', () => {
  for (const address of [
    ...['/postgresql/2027-01-01', '/orm/under-load/postgresql/newest'],
    '/orm/checkout/postgresql/2027-01-01/bun/way-fewer-calls',
  ]) {
    assert.equal(textOfAddress(addressFrom(address)), address);
  }
  assert.equal(newestAddressOf(addressFrom('/postgresql/2027-01-01')), '/');
  for (const address of [
    ...[
      'orm/checkout',
      '/orm/checkout',
      '/orm/checkout/postgresql/newest',
      '/orm/none/postgresql/newest',
    ],
    ...['/orm/checkout/mysql/newest/node/alone', '/orm/checkout/postgresql/2027-13-01/node/alone'],
    ...['/orm/checkout/postgresql/newest/deno/alone', '/orm/checkout/postgresql/newest/node/none'],
    ...['/orm/all-orders/postgresql/newest/node/traffic-400', '/postgresql/newest/node'],
    '/orm/checkout/postgresql/newest/node/alone/more',
  ]) {
    assert.throws(() => addressFrom(address), /There is no answer at/, address);
  }
});

test('the code of every everyday task is found in every file that does it', () => {
  const files: [file: string, option?: Way['option']][] = [
    ...[['pg/calls'], ['prisma7/calls'], ['prisma8/calls']].map(([file]): [string] => [file ?? '']),
    ['prisma8/prepared-queries', 'prepared queries'],
    ['pg/named-statements', 'named statements'],
  ];
  const fileAt = gitFiles();
  for (const task of Object.keys(PAGES) as (keyof typeof PAGES)[]) {
    if (task === 'whole traffic') continue;
    assert.ok(viewsOf(task).length > 0);
    for (const [name, option] of files) {
      const code = `shop/${name}.ts`;
      const source = fileAt(HEAD, code);
      assert.ok(source, code);
      const cut = cutCode(source, task, { role: 'main', code, ...(option && { option }) });
      assert.ok(cut, `${task} in ${code}`);
      assert.doesNotMatch(cut.text, /new pg\.Pool|openDatabase\(|db\.runtime\(\)/);
    }
  }
});

test('code comes with the constants in its reach, and without others of the same name', () => {
  const source = `const FIRST = 'select 1';
const SECOND = \`\${FIRST} union select 2\`;
const UNUSED = 'select 3';
export const open = async (db) => {
  const list = await db.prepare(SECOND);
  return {
    async product() {
      const total = 'not this one';
      return total;
    },
    checkout: (id) => ({ UNUSED: list.query(id, total) }),
    otherWays: {
      'prepared-queries': {
        checkout: () => list.other(),
      },
    },
  };
};
`;
  const way = { role: 'main', code: 'shop/pg/calls.ts' } as const;
  assert.deepEqual(cutCode(source, 'checkout', way), {
    lines: [11, 11],
    text: [
      "const FIRST = 'select 1';",
      `const SECOND = \`\${FIRST} union select 2\`;`,
      'const list = await db.prepare(SECOND);',
      'checkout: (id) => ({ UNUSED: list.query(id, total) })',
    ].join('\n\n'),
  });
  const other = cutCode(source, 'checkout', { ...way, option: 'prepared queries' });
  assert.match(other?.text ?? '', /checkout: \(\) => list\.other\(\)$/);
  assert.equal(cutCode(source, 'my orders', way), undefined);
});

test('a commit that is not in our history gives no code', () => {
  const fileAt = gitFiles();
  assert.match(fileAt(HEAD, 'package.json') ?? '', /prisma-benchmarks/);
  for (const commit of ['0'.repeat(40), `${HEAD}-dirty`, 'HEAD', '--help']) {
    assert.equal(fileAt(commit, 'package.json'), undefined, commit);
  }
});

test('read SQL has to stand under its own id', () => {
  inFolder((folder) => {
    const sql = 'select 1';
    writeFileSync(join(folder, `${sqlIdOf(sql)}.sql`), sql);
    assert.deepEqual([...readSql(folder)], [[sqlIdOf(sql), sql]]);
    writeFileSync(join(folder, `${sqlIdOf(sql)}.sql`), 'select 2');
    assert.throws(() => readSql(folder), /should be named/);
  });
  assert.deepEqual([...readSql(join(root, 'no-such-folder'))], []);
});

test('without an answer from GitHub, the date of a build is missing and nothing else', async (t) => {
  const commit = 'a'.repeat(40);
  const answerWith = (answer: () => Promise<Response>) =>
    t.mock.method(globalThis, 'fetch', answer);
  answerWith(async () => {
    throw new Error(PLANTED);
  });
  assert.equal((await datesOfBuilds([commit])).size, 0);
  answerWith(async () => Response.json({ commit: { committer: { date: PLANTED } } }));
  assert.equal((await datesOfBuilds([commit])).size, 0);
  answerWith(async () =>
    Response.json({ commit: { committer: { date: '2026-12-31T10:00:00Z' } } }),
  );
  assert.deepEqual([...(await datesOfBuilds([commit, 'unknown']))], [[commit, '2026-12-31']]);
});

test('of several runs on a day, the first complete one counts', () => {
  const night = nightOf(1);
  const at = (hour: string, isWhole: boolean) => {
    const { measurements } = night.run;
    const start = `2027-01-01T${hour}:00:00.000Z`;
    const some = isWhole ? measurements : measurements.filter(({ tool }) => tool.name === 'pg');
    return { ...night, file: hour, run: { ...night.run, start, measurements: some } };
  };
  const chosen = (...all: ReturnType<typeof at>[]) => oneForEachDay(all).map(({ file }) => file);
  assert.deepEqual(chosen(at('11', true), at('05', false), at('09', true)), ['09']);
  assert.deepEqual(chosen(at('11', false), at('05', false)), ['05']);
});

test('nights are read from a folder as files by others, and short runs are left out', () => {
  inFolder((folder) => {
    const { run } = nightOf(1, [], {
      machine: { ...nightOf(1).run.machine, system: foreignText('x') },
    });
    writeFileSync(join(folder, 'one.json'), JSON.stringify(run));
    writeFileSync(join(folder, 'README.md'), 'no results');
    assert.deepEqual(
      readNights(folder).map(({ date, file }) => [date, file]),
      [['2027-01-01', 'one.json']],
    );
    writeFileSync(join(folder, 'two.json'), JSON.stringify({ ...run, unknown: PLANTED }));
    assert.throws(() => readNights(folder));
  });
});
