/**
 * Fetches the nights from the machine that measures, and publishes those that are new:
 *   NIGHTS_MACHINE='<what ssh needs to reach it>' node scripts/shop/nights/publish.ts
 * It runs on another machine, because the one that measures runs many packages by others, and so has no key.
 * It needs a git that may push, and a gh that may open issues. Run it every day, also when no night has come:
 * then it opens an issue.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Call, tell } from '../../nightly/issues.ts';
import { main } from '../../tools.ts';
import { readRun } from '../results.ts';
import { hoursSince, isComplete, page, problemToday } from './page.ts';

const REPOSITORY = 'prisma/benchmarks';
const REMOTE = process.env['NIGHTS_REMOTE'] ?? `git@github.com:${REPOSITORY}`;
const BRANCH = 'shop-nights';
const LABEL = 'shop-nights';
/** A run that began so recently and isn't complete may still go on. */
const STILL_RUNNING_HOURS = 12;

function output(command: string[], cwd?: string, input?: string): string {
  const [program = '', ...args] = command;
  const { status, stdout, stderr, error } = spawnSync(program, args, {
    ...{ cwd, input, encoding: 'utf8', timeout: 5 * 60_000, maxBuffer: 2 ** 30 },
  });
  if (status !== 0) throw new Error(`${program} failed: ${error?.message ?? stderr}`);
  return stdout;
}

const github: Call = async (method, path, sent) => {
  const answer = output(
    [
      'gh',
      'api',
      '--method',
      method,
      `repos/${REPOSITORY}/${path}`,
      ...(sent ? ['--input', '-'] : []),
    ],
    undefined,
    sent && JSON.stringify(sent),
  );
  return answer === '' ? undefined : JSON.parse(answer);
};

/** Copies the results that the branch doesn't have yet, and returns what went wrong. */
function fetchNew(machine: string[], results: string): string[] {
  const remote = '/root/benchmarks/.builds/shop-results';
  const onMachine = (command: string) =>
    output(['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=30', ...machine, command]);
  const problems: string[] = [];
  const attempt = <T>(what: string, action: () => T): T | undefined => {
    try {
      return action();
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
      problems.push(what);
      return undefined;
    }
  };
  const names = attempt('The machine that measures could not be reached.', () =>
    onMachine(`ls ${remote}`),
  );
  for (const name of names?.split('\n') ?? []) {
    const file = join(results, name);
    if (!/^\d{4}-\d\d-\d\dT[\dZ-]+\.json$/.test(name) || existsSync(file)) continue;
    const isKept = attempt(`${name} could not be read.`, () => {
      writeFileSync(file, onMachine(`cat ${remote}/${name}`));
      const run = readRun(file);
      return isComplete(run) || hoursSince(run, new Date()) > STILL_RUNNING_HOURS;
    });
    if (!isKept) rmSync(file, { force: true });
  }
  return problems;
}

/** Nothing published may say where we measure. */
function requireNoAddress(folder: string, machine: string[]): void {
  const host = (machine.at(-1) ?? '').replace(/^.*@/, '');
  const secrets = [host, host.split('.')[0] ?? ''].filter((each) => each.length > 3);
  for (const name of readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
    if (name.startsWith('.git') || !/\.(json|md)$/.test(name)) continue;
    const text = readFileSync(join(folder, name), 'utf8');
    if (secrets.some((each) => text.includes(each))) {
      throw new Error(`${name} names the machine, so nothing was published.`);
    }
  }
}

await main(async () => {
  const machine = process.env['NIGHTS_MACHINE']?.split(' ').filter(Boolean) ?? [];
  if (machine.length === 0) throw new Error('NIGHTS_MACHINE is not set.');
  const folder = mkdtempSync(join(tmpdir(), 'shop-nights-'));
  try {
    const git = (...args: string[]) => output(['git', ...args], folder);
    git('init', '--quiet', '--initial-branch', BRANCH);
    git('remote', 'add', 'origin', REMOTE);
    if (git('ls-remote', '--heads', 'origin', BRANCH) !== '') {
      git('fetch', '--quiet', '--depth', '1', 'origin', BRANCH);
      git('reset', '--quiet', '--hard', 'FETCH_HEAD');
    }
    const results = join(folder, 'results');
    mkdirSync(results, { recursive: true });
    const problems = fetchNew(machine, results);

    const nights = readdirSync(results)
      .toSorted()
      .toReversed()
      .map((file) => ({ file, run: readRun(join(results, file)) }));
    if (nights.length > 0) writeFileSync(join(folder, 'README.md'), page(nights));
    requireNoAddress(folder, machine);
    git('add', '--all');
    if (git('status', '--porcelain') !== '') {
      const day = nights[0]?.run.start.slice(0, 10);
      git('commit', '--quiet', '--signoff', '--message', `Add the results of the night of ${day}`);
      git('push', '--quiet', 'origin', `HEAD:refs/heads/${BRANCH}`);
      console.log(`Published ${day}`);
    }

    const today = problemToday(nights[0]?.run, new Date());
    if (today) problems.unshift(today);
    for (const problem of problems) console.error(problem);
    await tell(github, {
      label: LABEL,
      problem:
        problems.length === 0
          ? undefined
          : {
              title: 'The nights of the shop need a look',
              body: `${problems.join('\n\n')}\n\n[All nights](https://github.com/${REPOSITORY}/tree/${BRANCH}). This issue closes by itself when a night has come in without problems.\n`,
            },
      over: 'A night has come in without problems.',
      assignee: process.env['NIGHTLY_ASSIGNEE'],
    });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
