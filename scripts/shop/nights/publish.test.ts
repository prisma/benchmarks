import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { type Run, writeRun } from '../results.ts';
import { clients, measured, missing, night, without } from './example.ts';

const [latest, dev] = clients;
const good = clients.flatMap(measured);
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const fileOf = ({ start }: Run) => `${start.replace(/[:.]/g, '-')}.json`;

/** `ssh` runs the command here. `gh` keeps the text of one issue, and notes what it was asked. */
const SSH = `#!/usr/bin/env bash
cd "$STANDINS" && eval "\${@: -1}"
`;
const GH = `#!/usr/bin/env bash
cd "$STANDINS"
sent=$([[ " $* " == *" --input "* ]] && cat)
echo "$3 $4 $sent" >> asked
case "$3 $4" in
  "GET "*) cat issue 2> /dev/null || echo '[]' ;;
  "POST "*/issues) echo "[\${sent%?},\\"number\\":7,\\"state\\":\\"open\\"}]" > issue; echo '{"number":7}' ;;
  "PATCH "*) if [[ $sent == *'"closed"'* ]]; then rm issue; else echo "[\${sent%?},\\"number\\":7}]" > issue; fi; echo '{}' ;;
  *) echo '{}' ;;
esac
`;

/** A machine that measures, a remote and GitHub, all in a folder of this computer. */
function standIns(t: TestContext) {
  const folder = mkdtempSync(join(tmpdir(), 'publish-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const results = join(folder, 'benchmarks/.builds/shop-results');
  const remote = join(folder, 'remote.git');
  mkdirSync(results, { recursive: true });
  mkdirSync(join(folder, 'bin'));
  for (const [name, text] of Object.entries({ ssh: SSH, gh: GH })) {
    writeFileSync(join(folder, 'bin', name), text);
    chmodSync(join(folder, 'bin', name), 0o755);
  }
  const person = { NAME: 'Test', EMAIL: 'test@example.com' };
  const env = {
    ...process.env,
    ...{ PATH: `${join(folder, 'bin')}:${process.env['PATH']}`, STANDINS: folder },
    ...{ NIGHTS_REMOTE: remote, NIGHTS_SSH_ARGS: '-i key nights@secret-name.internal' },
    ...{ GIT_CONFIG_GLOBAL: '/dev/null', NIGHTLY_ASSIGNEE: '' },
    ...{ GIT_AUTHOR_NAME: person.NAME, GIT_AUTHOR_EMAIL: person.EMAIL },
    ...{ GIT_COMMITTER_NAME: person.NAME, GIT_COMMITTER_EMAIL: person.EMAIL },
  };
  const git = (...args: string[]) => spawnSync('git', args, { env, encoding: 'utf8' }).stdout;
  git('init', '--quiet', '--bare', remote);
  const asked = join(folder, 'asked');
  return {
    ...{ folder, remote },
    add: (run: Run, name = fileOf(run)) => writeRun(join(results, name), run),
    /** Returns the exit code, what GitHub was asked to change, and the files of the branch. */
    publish() {
      rmSync(asked, { force: true });
      const script = join(import.meta.dirname, 'publish.ts');
      const { status, stderr } = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
      const changes = readFileSync(asked, 'utf8')
        .split('\n')
        .filter((line) => /^P/.test(line));
      const files = git('--git-dir', remote, 'ls-tree', '-r', '--name-only', 'shop-nights');
      return { status, stderr, changes: changes.join('\n'), files: files.split('\n') };
    },
    page: () => git('--git-dir', remote, 'show', 'shop-nights:README.md'),
    published: (run: Run) => git('--git-dir', remote, 'show', `shop-nights:results/${fileOf(run)}`),
    hasIssue: () => existsSync(join(folder, 'issue')),
  };
}

test('it starts without the packages of the repository, which are not installed where it runs', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'without-packages-'));
  t.after(() => rmSync(folder, { recursive: true }));
  const repository = join(import.meta.dirname, '../../..');
  for (const name of ['package.json', 'scripts', 'shop'])
    cpSync(join(repository, name), join(folder, name), {
      recursive: true,
      filter: (path) => !path.endsWith('node_modules'),
    });
  const { NIGHTS_SSH_ARGS: _, ...env } = process.env;
  const script = join(folder, 'scripts/shop/nights/publish.ts');
  const { stderr } = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
  assert.match(stderr, /^Set NIGHTS_SSH_ARGS/);
});

test('a good night is published once, and closes the issue', (t) => {
  const { add, publish, page, hasIssue } = standIns(t);
  assert.match(publish().changes, /POST .*There are no results of a night yet/);
  assert.ok(hasIssue());
  const run = night(good, hoursAgo(15));
  add(run);
  const { status, files, stderr } = publish();
  assert.equal(status, 0, stderr);
  assert.ok(files.includes(`results/${fileOf(run)}`));
  assert.match(page(), /as it should be/);
  assert.ok(!hasIssue());
  assert.equal(publish().changes, '');
});

test('a night that ended early is published, and an issue says so, with a comment only when it changes', (t) => {
  const { add, publish } = standIns(t);
  add(night(measured(latest), hoursAgo(33)));
  assert.match(publish().changes, /No results have come since/);
  add(night(measured(latest), hoursAgo(15)));
  assert.match(publish().changes, /comments .*1 of 3 servers/);
  add(night(measured(latest), hoursAgo(14)));
  assert.doesNotMatch(publish().changes, /comments/);
});

test('a night that may still go on, and a short trial, are left where they are', (t) => {
  const { add, publish } = standIns(t);
  add(night(measured(latest), hoursAgo(1)));
  const short = good.map((each) => ({ ...each, ...(each.step === 'warm-up' && { seconds: 10 }) }));
  add(night(short, hoursAgo(15)));
  const { files, stderr, changes } = publish();
  assert.deepEqual(files, [''], stderr);
  assert.match(changes, /There are no results/);
});

test('a file that names the machine is left out alone, and nothing public names it', (t) => {
  const { add, publish, page } = standIns(t);
  const failed = (text: string) => without(dev, missing('not installed', text));
  for (const [i, text] of ['no route to 10.1.2.3', 'lost secret-name'].entries()) {
    const planted = night([...measured(latest), ...failed(text)], hoursAgo(15 - i));
    add(planted);
    const { changes, files } = publish();
    assert.match(changes, new RegExp(`The results ${fileOf(planted)} could not be fetched`));
    assert.doesNotMatch(changes, /10\.1\.2\.3|secret-name/);
    assert.deepEqual(files, ['']);
  }
  const later = night([...measured(latest), ...failed('no route to 127.0.0.1')], hoursAgo(13));
  add(later);
  const { changes, files } = publish();
  assert.doesNotMatch(changes, /could not be fetched/);
  assert.match(changes, /has no figures, because it could not be installed/);
  assert.doesNotMatch(changes, /no route/);
  assert.equal(files.filter((file) => file.startsWith('results/')).length, 1);
  assert.doesNotMatch(page(), /secret-name/);
});

test('the machine that measures cannot write lines of its own into the log', (t) => {
  const { folder, add, publish } = standIns(t);
  const run = night(good, hoursAgo(15));
  const forged = 'x\n::error::forged\u001b[2J\u2028more';
  add({ ...run, benchmarkCommit: forged });
  const refused = publish();
  // What `ssh` writes when it fails comes from there, too.
  const ssh = join(folder, 'bin/ssh');
  writeFileSync(ssh, `#!/usr/bin/env bash\nprintf 'lost\\n::error::forged\\033[2J' >&2\nexit 1\n`);
  for (const { status, stderr } of [refused, publish()]) {
    assert.equal(status, 1);
    assert.match(stderr, /forged/);
    assert.ok(!stderr.includes('\u001b') && !/^(::|more)/m.test(stderr), stderr);
  }
});

test('the results are published as they were read, and too large a file is not read', (t) => {
  const { folder, add, publish, published } = standIns(t);
  const run = night(
    [...measured(latest), ...without(dev, missing('not installed', 'It\nfailed\u202e'))],
    hoursAgo(15),
  );
  add(run);
  publish();
  assert.match(published(run), /"details":"It\\nfailed "/);
  const large = night(good, hoursAgo(14));
  add(large);
  const file = join(folder, 'benchmarks/.builds/shop-results', fileOf(large));
  appendFileSync(file, ' '.repeat(21 * 2 ** 20));
  assert.match(publish().changes, new RegExp(`The results ${fileOf(large)} could not be fetched`));
});

test('a file whose name is not its start is refused, and one from the future is not named for good', (t) => {
  const { add, publish } = standIns(t);
  add(night(good, hoursAgo(15)), '2099-01-01T21-00-00-000Z.json');
  add(night(good, hoursAgo(15)), '2026-01-01T21-00-00-000Z.json');
  const { changes, files, stderr } = publish();
  assert.deepEqual(files, ['']);
  assert.match(stderr, /times in the future \(1\): 2099/);
  assert.match(changes, /results 2026-01-01T21-00-00-000Z\.json could not be fetched/);
  assert.doesNotMatch(changes, /2099/);
});

test('many spoiled files neither silence the alarm nor hold up the newest night', (t) => {
  const { folder, add, publish } = standIns(t);
  const results = join(folder, 'benchmarks/.builds/shop-results');
  for (let i = 0; i < 900; i++) {
    const nameOf = (year: number) => `${year}-01-01T00-00-00-${String(i).padStart(3, '0')}Z.json`;
    for (const year of [2025, 2099]) writeFileSync(join(results, nameOf(year)), '{}');
  }
  const first = publish();
  assert.equal(first.changes.match(/could not be fetched/g)?.length, 10);
  assert.match(first.stderr, /newest 10 of 900 new files/);
  const run = night(good, hoursAgo(15));
  add(run);
  const { files, hasIssue } = { ...publish(), hasIssue: existsSync(join(folder, 'issue')) };
  assert.ok(files.includes(`results/${fileOf(run)}`));
  assert.ok(!hasIssue);
});

test('an issue is never too long for GitHub', (t) => {
  const { add, publish } = standIns(t);
  const [first] = measured(latest);
  assert(first);
  const many = Array.from({ length: 3000 }, (_, i) => ({
    ...without(latest, missing('not installed'))[0],
    ...{ tool: { ...first.tool, version: `1.${i}.0` } },
  })) as typeof good;
  add(night(many, hoursAgo(15)));
  const { changes } = publish();
  assert.match(changes, /There are more problems than an issue can hold/);
  assert.ok(changes.length < 65_536, String(changes.length));
});

test('what a tool wrote is neither in the issue nor on the page', (t) => {
  const { add, publish, page } = standIns(t);
  const text = 'failed\r\r@somebody [x](https://evil.example)';
  add(night([...measured(latest), ...without(dev, missing('not installed', text))], hoursAgo(15)));
  assert.doesNotMatch(publish().changes, /somebody|evil/);
  assert.doesNotMatch(page(), /somebody|evil/);
});

test('results that cannot be pushed are a problem', (t) => {
  const { add, publish, remote } = standIns(t);
  add(night(good, hoursAgo(15)));
  const hook = join(remote, 'hooks/pre-receive');
  mkdirSync(join(remote, 'hooks'), { recursive: true });
  writeFileSync(hook, '#!/bin/sh\nexit 1\n');
  chmodSync(hook, 0o755);
  const { status, changes } = publish();
  assert.equal(status, 1);
  assert.match(changes, /POST .*could not be published/);
});
