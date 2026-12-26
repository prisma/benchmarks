import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { promisify } from 'node:util';
import { allTimes, exampleResult } from './example.ts';

const folder = mkdtempSync(join(tmpdir(), 'nightly-'));
after(() => rmSync(folder, { recursive: true }));

/** What GitHub was asked to change, and what it answers to the question how far `dev` is behind. */
const changes: string[] = [];
let oldestMissing = new Date();
let labels: { name: string }[] = [];
let isDown = false;
const github = createServer(async (request, response) => {
  const [method, url] = [request.method, request.url ?? ''];
  const sent = (await request.toArray()).join('');
  if (method !== 'GET') changes.push(`${method} ${url.replace('/repos/prisma/benchmarks/', '')}`);
  if (isDown) response.statusCode = 502;
  const answer = () => {
    if (url.includes('/compare/')) {
      return {
        ahead_by: 2,
        commits: [{ commit: { committer: { date: oldestMissing.toISOString() } } }],
      };
    }
    if (url.includes('/issues?')) return [];
    if (method === 'GET') return { number: 7, state: 'open', labels };
    return { ...JSON.parse(sent), number: 7 };
  };
  response.setHeader('content-type', 'application/json').end(JSON.stringify(answer()));
}).listen(0, '127.0.0.1');
await once(github, 'listening');
github.unref();

const run = (args: string[], settings: Record<string, string> = {}) =>
  promisify(execFile)(process.execPath, [join(import.meta.dirname, 'nightly.ts'), ...args], {
    env: {
      ...process.env,
      GITHUB_API_URL: `http://127.0.0.1:${(github.address() as AddressInfo).port}`,
      GITHUB_REPOSITORY: 'prisma/benchmarks',
      GITHUB_RUN_ID: '1',
      GITHUB_SERVER_URL: 'https://github.com',
      GITHUB_TOKEN: 'none',
      ...settings,
    },
  });

const branch = join(folder, 'branch');
const stateNow = () => JSON.parse(readFileSync(join(branch, 'state.json'), 'utf8'));

/** One night, and what it changed on GitHub. */
async function night(date: string, first: number, second?: number): Promise<string[]> {
  const measured = join(folder, date);
  const results = { first: exampleResult(allTimes(first), { date }) } as Record<string, unknown>;
  if (second !== undefined) {
    const candidate = '8.1.0-dev.2';
    results['second'] = exampleResult(allTimes(second), { date, others: [], candidate });
  }
  for (const [name, result] of Object.entries(results)) {
    mkdirSync(join(measured, name), { recursive: true });
    writeFileSync(join(measured, name, 'result.json'), JSON.stringify(result));
  }
  mkdirSync(branch, { recursive: true });
  changes.length = 0;
  await run(['record', branch, join(measured, 'first'), join(measured, 'second')]);
  return [...changes];
}

test('three nights: nothing to tell, then a slowdown, then somebody accepts it', async () => {
  assert.deepEqual(await night('2026-12-24', 1), []);
  assert.equal(stateNow().reference.version, '8.0.1');

  assert.deepEqual(await night('2026-12-25', 1.05, 1.05), ['POST labels', 'POST issues']);
  assert.equal(stateNow().slowdown.issue, 7);
  assert.match(readFileSync(join(branch, 'README.md'), 'utf8'), /2026-12-25 .*slower/);

  labels = [{ name: 'accepted' }];
  const accepting = await night('2026-12-26', 1.05, 1.05);
  assert.deepEqual(accepting, ['POST issues/7/comments', 'PATCH issues/7']);
  assert.equal(stateNow().reference.version, '8.1.0-dev.2');
  assert.equal(stateNow().slowdown, undefined);
  labels = [];
});

test('a dev that has been behind main for more than a day opens an issue', async () => {
  rmSync(branch, { recursive: true, force: true });
  oldestMissing = new Date('2026-12-20T10:00:00Z');
  assert.deepEqual(await night('2026-12-26', 1), ['POST issues']);
  assert.match(readFileSync(join(branch, 'README.md'), 'utf8'), /behind `main` of prisma\/orm/);
});

test('when GitHub fails, the night is kept, and the next one tells what this one could not', async () => {
  rmSync(branch, { recursive: true, force: true });
  oldestMissing = new Date();
  isDown = true;
  await assert.rejects(night('2026-12-25', 1.05, 1.05), /502/);
  isDown = false;
  assert.match(readFileSync(join(branch, 'README.md'), 'utf8'), /2026-12-25 .*slower/);
  assert.equal(existsSync(join(branch, 'state.json')), false);
  assert.deepEqual(await night('2026-12-26', 1.05, 1.05), ['POST labels', 'POST issues']);
});

test('a result that is not valid is refused before anything is written', async () => {
  rmSync(branch, { recursive: true, force: true });
  mkdirSync(join(folder, 'bad'));
  writeFileSync(join(folder, 'bad/result.json'), '{"date":"<script>"}');
  await assert.rejects(run(['record', branch, join(folder, 'bad'), 'none']), /not valid/);
  assert.equal(existsSync(branch), false);
});

test('a failed job opens an issue, and a night on which all went well opens none', async () => {
  changes.length = 0;
  const needs = (measure: string) => ({
    NEEDS: JSON.stringify({ measure: { result: measure }, confirm: { result: 'skipped' } }),
  });
  await run(['failed'], needs('success'));
  assert.deepEqual(changes, []);
  await run(['failed'], needs('failure'));
  assert.deepEqual(changes, ['POST issues']);
});

test('the look at a result names the version to measure again', async () => {
  const file = join(folder, 'output');
  mkdirSync(join(folder, 'look'));
  writeFileSync(join(folder, 'look/result.json'), JSON.stringify(exampleResult(allTimes(1.05))));
  await run(['look', join(folder, 'look'), 'false'], { GITHUB_OUTPUT: file });
  assert.equal(readFileSync(file, 'utf8'), 'dev=8.1.0-dev.2\nagain=true\n');
});
