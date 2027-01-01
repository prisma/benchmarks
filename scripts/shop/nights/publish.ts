/**
 * Fetches the nights from the machine that measures, and publishes those that are new:
 *   NIGHTS_SSH_ARGS='<options for ssh> nights@<host>' node scripts/shop/nights/publish.ts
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
import { writeRun } from '../results.ts';
import { hoursSince, isComplete, lastNightProblem, type Night, page } from './page.ts';
import { isShort, readUntrustedRun } from './untrusted-run.ts';

const REPOSITORY = 'prisma/benchmarks';
const REMOTE = process.env['NIGHTS_REMOTE'] ?? `git@github.com:${REPOSITORY}`;
const BRANCH = 'shop-nights';
const LABEL = 'shop-nights';
/** A run that isn't complete may still go on for so long. After that, systemd ends it. */
const STILL_RUNNING_HOURS = Number(
  /^night_limit_hours=(\d+)$/m.exec(
    readFileSync(join(import.meta.dirname, 'set-up.sh'), 'utf8'),
  )?.[1],
);
if (!(STILL_RUNNING_HOURS > 0)) throw new Error('set-up.sh has no line with night_limit_hours');
/** Of all that a command may answer, also the one that reads a file. The results of a short run have 1.6 MB. */
const MOST_BYTES = 20 * 2 ** 20;
/** Files that are fetched at a time, the newest first, so that no number of them can keep the publisher busy for good. */
const MOST_FILES = 10;
/** GitHub takes a text of 65,536 characters. With a longer one, no issue would open. */
const LONGEST_ISSUE = 30_000;
/** The start of the run. */
const FILE_NAME = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z\.json$/;

/** One line without control characters, because the machine that measures may have written a part of it. */
const inOneLine = (message: unknown) =>
  String(message instanceof Error ? message.message : message)
    .replace(/[^\x20-\x7e]+/g, ' ')
    .slice(0, 5000);

function runSync(command: string[], cwd?: string, input?: string): string {
  const [program = '', ...args] = command;
  const { status, stdout, stderr, error } = spawnSync(program, args, {
    ...{ cwd, input, encoding: 'utf8', timeout: 5 * 60_000, maxBuffer: MOST_BYTES },
  });
  if (status !== 0) throw new Error(`${program} failed: ${error?.message ?? stderr}`);
  return stdout;
}

const github: Call = async (method, path, sent) => {
  const answer = runSync(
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

/** What went wrong today, for a public issue, so in our own words. The log has the errors themselves. */
const problems: string[] = [];

function attempt<T>(problem: string, action: () => T): T | undefined {
  try {
    return action();
  } catch (error) {
    console.error(inOneLine(error));
    problems.push(problem);
    return undefined;
  }
}

/** As many lines as an issue can hold. */
function shortened(text: string): string {
  if (text.length <= LONGEST_ISSUE) return text;
  const start = text.slice(0, LONGEST_ISSUE);
  return `${start.slice(0, start.lastIndexOf('\n') + 1 || undefined)}\n\nThere are more problems than an issue can hold.`;
}

/** Whether a text says where we measure. */
function namesMachine(text: string, sshArgs: string[]): boolean {
  const host = (sshArgs.at(-1) ?? '').replace(/^.*@/, '');
  const names = [host, host.split('.')[0] ?? ''].filter((each) => each.length > 3);
  const privateAddress = /\b(10|100)(\.\d{1,3}){3}\b/;
  return names.some((each) => text.includes(each)) || privateAddress.test(text);
}

/** Copies the results of complete nights that the branch doesn't have yet. */
function fetchNewResults(sshArgs: string[], results: string): void {
  const remote = 'benchmarks/.builds/shop-results';
  const onMachine = (command: string) =>
    runSync([
      ...['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=30', '-o', 'ForwardAgent=no'],
      ...[...sshArgs, command],
    ]);
  const names = attempt(
    'The list of results could not be fetched from the machine that measures.',
    () => onMachine(`ls ${remote}`),
  );
  const refused: string[] = [];
  const now = new Date().toISOString().replace(/[:.]/g, '-');
  const missing = (names?.split('\n') ?? [])
    .filter((name) => FILE_NAME.test(name) && !existsSync(join(results, name)))
    .toSorted()
    .toReversed();
  // They would take the place of the real ones every day, for good.
  const fromTheFuture = missing.filter((name) => name > now);
  if (fromTheFuture.length > 0) {
    console.error(
      `Not published, because their names are times in the future (${fromTheFuture.length}): ${fromTheFuture[0]}`,
    );
  }
  const past = missing.slice(fromTheFuture.length);
  if (past.length > MOST_FILES) {
    console.error(`Only the newest ${MOST_FILES} of ${past.length} new files are fetched today.`);
  }
  for (const name of past.slice(0, MOST_FILES)) {
    const file = join(results, name);
    let isKept = false;
    try {
      writeFileSync(file, onMachine(`cat ${remote}/${name}`));
      const run = readUntrustedRun(file);
      // What is published is what we have read, and not the file that came.
      writeRun(file, run);
      if (namesMachine(readFileSync(file, 'utf8'), sshArgs))
        throw new Error('It says where we measure.');
      // The names give the order of the nights.
      if (name !== `${run.start.replace(/[:.]/g, '-')}.json`) {
        throw new Error(`The run began at ${run.start}, which its name doesn't say.`);
      }
      if (isShort(run)) console.log(`Not published, because it was measured with --short: ${name}`);
      else isKept = isComplete(run) || hoursSince(run, new Date()) > STILL_RUNNING_HOURS;
    } catch (error) {
      console.error(`Not published: ${name}. ${inOneLine(error)}`);
      refused.push(name);
    }
    if (!isKept) rmSync(file, { force: true });
  }
  // One that was refused stays on the machine. Once a later night is published, nobody has to know any more.
  const newest = readdirSync(results).toSorted().at(-1) ?? '';
  for (const name of refused) {
    if (name > newest) problems.push(`The results ${name} could not be fetched, or were refused.`);
  }
}

/** Brings the branch up to date, and returns its nights, the newest first. */
function fetchAndPublish(folder: string, sshArgs: string[]): Night[] {
  const git = (...args: string[]) => runSync(['git', ...args], folder);
  git('init', '--quiet', '--initial-branch', BRANCH);
  git('remote', 'add', 'origin', REMOTE);
  if (git('ls-remote', '--heads', 'origin', BRANCH) !== '') {
    git('fetch', '--quiet', '--depth', '1', 'origin', BRANCH);
    git('reset', '--quiet', '--hard', 'FETCH_HEAD');
  }
  const results = join(folder, 'results');
  mkdirSync(results, { recursive: true });
  fetchNewResults(sshArgs, results);

  const nights = readdirSync(results)
    .filter((file) => FILE_NAME.test(file))
    .toSorted()
    .toReversed()
    .map((file): Night => {
      try {
        return { file, run: readUntrustedRun(join(results, file)) };
      } catch {
        // It could be read when it was published, so its format is older.
        return { file };
      }
    });
  attempt('The new results could not be published.', () => {
    if (nights.length === 0) return;
    writeFileSync(join(folder, 'README.md'), page(nights));
    git('add', '--all');
    if (git('status', '--porcelain') === '') return;
    const day = nights[0]?.file.slice(0, 10);
    git('commit', '--quiet', '--signoff', '--message', `Add the results of the night of ${day}`);
    git('push', '--quiet', 'origin', `HEAD:refs/heads/${BRANCH}`);
    console.log(`Published ${day}`);
  });
  return nights;
}

const withoutDates = (text: string) => text.replace(/\d{4}-\d\d-\d\d[\dTZ-]*/g, '');

/**
 * Keeps one issue open while something is wrong. When the problems change, it also gets a comment, because
 * GitHub tells nobody about a change of its text.
 */
async function tellProblems(sshArgs: string[]): Promise<void> {
  const all = shortened(problems.join('\n\n'));
  const text = namesMachine(all, sshArgs)
    ? 'Something is wrong that must not be said in public. The log has it.'
    : all;
  const open = (await github('GET', `issues?state=open&labels=${LABEL}`)) as { body?: string }[];
  const isNew = !withoutDates(open[0]?.body ?? '').startsWith(withoutDates(text));
  await tell(github, {
    label: LABEL,
    problem:
      problems.length === 0
        ? undefined
        : {
            title: 'The nightly runs of the shop benchmark have a problem',
            body: `${text}\n\nMore is in the log of \`publish.ts\`, on the machine that runs it. [All nights](https://github.com/${REPOSITORY}/tree/${BRANCH}). This issue closes by itself when a night has come in without problems.\n`,
          },
    news: isNew ? `The problems have changed. These are all of today:\n\n${text}` : undefined,
    over: 'A night has come in without problems.',
    assignee: process.env['NIGHTLY_ASSIGNEE'],
  });
}

async function publish(): Promise<void> {
  const sshArgs = process.env['NIGHTS_SSH_ARGS']?.split(' ').filter(Boolean) ?? [];
  if (sshArgs.length === 0) {
    throw new Error(
      "Set NIGHTS_SSH_ARGS to what ssh needs to reach the machine that measures, with the host at the end, such as '-i <key> nights@<host>'.",
    );
  }
  const folder = mkdtempSync(join(tmpdir(), 'shop-nights-'));
  try {
    const nights = attempt(
      `The branch ${BRANCH} could not be fetched or read, so nothing was published.`,
      () => fetchAndPublish(folder, sshArgs),
    );
    const last = nights?.find(({ run }) => run !== undefined)?.run;
    const problem = attempt('The last night could not be checked for problems.', () =>
      nights ? lastNightProblem(last, new Date()) : undefined,
    );
    if (problem) problems.unshift(problem);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  await tellProblems(sshArgs);
  if (problems.length > 0) throw new Error(problems.join('\n\n'));
}

await main(() =>
  publish().catch((error) => {
    throw new Error(inOneLine(error));
  }),
);
