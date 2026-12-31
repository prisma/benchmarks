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
import { isFull, readNight } from './night.ts';
import { hoursSince, isComplete, type Night, page, problemToday } from './page.ts';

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

/** What went wrong today, in our own words. The log has the errors themselves. */
const problems: string[] = [];

function attempt<T>(problem: string, action: () => T): T | undefined {
  try {
    return action();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    problems.push(problem);
    return undefined;
  }
}

/** Copies the results that the branch doesn't have yet. */
function fetchNew(machine: string[], results: string): void {
  const remote = 'benchmarks/.builds/shop-results';
  const onMachine = (command: string) =>
    output([
      ...['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=30', '-o', 'ForwardAgent=no'],
      ...[...machine, command],
    ]);
  const names = attempt('The machine that measures could not be reached.', () =>
    onMachine(`ls ${remote}`),
  );
  for (const name of names?.split('\n') ?? []) {
    const file = join(results, name);
    if (!/^\d{4}-\d\d-\d\dT[\dZ-]+\.json$/.test(name) || existsSync(file)) continue;
    const isKept = attempt(`${name} could not be read.`, () => {
      writeFileSync(file, onMachine(`cat ${remote}/${name}`));
      const run = readNight(file);
      if (!isFull(run)) {
        console.log(`${name} is a short trial, and no night.`);
        return false;
      }
      return isComplete(run) || hoursSince(run, new Date()) > STILL_RUNNING_HOURS;
    });
    if (!isKept) rmSync(file, { force: true });
  }
}

/** Nothing published may say where we measure. */
function requireNoAddress(folder: string, machine: string[]): void {
  const host = (machine.at(-1) ?? '').replace(/^.*@/, '');
  const secrets = [host, host.split('.')[0] ?? ''].filter((each) => each.length > 3);
  for (const name of readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
    if (name.startsWith('.git') || !/\.(json|md)$/.test(name)) continue;
    const text = readFileSync(join(folder, name), 'utf8');
    const privateAddress = /\b(10|100)(\.\d{1,3}){3}\b/;
    if (secrets.some((each) => text.includes(each)) || privateAddress.test(text)) {
      throw new Error(`${name} names the machine, so nothing was published.`);
    }
  }
}

/** Brings the branch up to date, and returns its nights, the newest first. */
function publish(folder: string, machine: string[]): Night[] {
  const git = (...args: string[]) => output(['git', ...args], folder);
  git('init', '--quiet', '--initial-branch', BRANCH);
  git('remote', 'add', 'origin', REMOTE);
  if (git('ls-remote', '--heads', 'origin', BRANCH) !== '') {
    git('fetch', '--quiet', '--depth', '1', 'origin', BRANCH);
    git('reset', '--quiet', '--hard', 'FETCH_HEAD');
  }
  const results = join(folder, 'results');
  mkdirSync(results, { recursive: true });
  const published = new Set(readdirSync(results));
  fetchNew(machine, results);

  const nights = readdirSync(results)
    .toSorted()
    .toReversed()
    .map((file): Night => {
      try {
        return { file, run: readNight(join(results, file)) };
      } catch (error) {
        // An older format. A new file that can't be read is not among them.
        if (published.has(file)) return { file };
        throw error;
      }
    });
  attempt('The new results could not be published.', () => {
    if (nights.length === 0) return;
    writeFileSync(join(folder, 'README.md'), page(nights));
    requireNoAddress(folder, machine);
    git('add', '--all');
    if (git('status', '--porcelain') === '') return;
    const day = nights[0]?.file.slice(0, 10);
    git('commit', '--quiet', '--signoff', '--message', `Add the results of the night of ${day}`);
    git('push', '--quiet', 'origin', `HEAD:refs/heads/${BRANCH}`);
    console.log(`Published ${day}`);
  });
  return nights;
}

/** Keeps one issue open while something is wrong, with a comment for each change, because only that is noticed. */
async function tellProblems(): Promise<void> {
  const text = problems.join('\n\n');
  const open = (await github('GET', `issues?state=open&labels=${LABEL}`)) as { body?: string }[];
  const isNew = !open[0]?.body?.startsWith(text);
  await tell(github, {
    label: LABEL,
    problem:
      problems.length === 0
        ? undefined
        : {
            title: 'The nights of the shop need a look',
            body: `${text}\n\n[All nights](https://github.com/${REPOSITORY}/tree/${BRANCH}). This issue closes by itself when a night has come in without problems.\n`,
          },
    news: isNew ? `This is new:\n\n${text}` : undefined,
    over: 'A night has come in without problems.',
    assignee: process.env['NIGHTLY_ASSIGNEE'],
  });
}

await main(async () => {
  const machine = process.env['NIGHTS_MACHINE']?.split(' ').filter(Boolean) ?? [];
  if (machine.length === 0) throw new Error('NIGHTS_MACHINE is not set.');
  const folder = mkdtempSync(join(tmpdir(), 'shop-nights-'));
  try {
    const nights = attempt('The branch with the nights could not be opened.', () =>
      publish(folder, machine),
    );
    const last = nights?.find(({ run }) => run !== undefined)?.run;
    const today = attempt('The last night could not be judged.', () =>
      nights ? problemToday(last, new Date()) : undefined,
    );
    if (today) problems.unshift(today);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  await tellProblems();
  if (problems.length > 0) throw new Error(problems.join('\n\n'));
});
