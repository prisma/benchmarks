/**
 * The steps of `.github/workflows/nightly.yml` that need more than a line of shell. The design:
 * the jobs that measure can only read, and the job that writes runs none of the measured packages.
 */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { readPublished } from '../registry.ts';
import type { Result } from '../report.ts';
import { main } from '../tools.ts';
import {
  type Call,
  growthNote,
  isAccepted,
  offerToAccept,
  type Problem,
  slowdownIssue,
  tell,
} from './issues.ts';
import {
  candidateOf,
  firstState,
  judge,
  needsSecondRun,
  referenceOf,
  type State,
} from './judge.ts';
import { type Behind, behindNote, FORMAT, type Night, ORM, page } from './page.ts';
import { readResult } from './result.ts';

/** `dev` is published minutes after each push to `main`, so a day means that this fails. */
const BEHIND_FOR_MS = 24 * 60 * 60 * 1000;

function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** `undefined` for what GitHub doesn't have, and for a label that it has already. */
async function github(method: string, path: string, sent?: Record<string, unknown>) {
  const response = await fetch(`${setting('GITHUB_API_URL')}/${path}`, {
    method,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${setting('GITHUB_TOKEN')}`,
    },
    signal: AbortSignal.timeout(30_000),
    ...(sent && { body: JSON.stringify(sent) }),
  });
  if (response.status === 404 || response.status === 410) return undefined;
  if (response.status === 422 && path.endsWith('/labels')) return undefined;
  if (!response.ok) {
    throw new Error(
      `GitHub answered ${method} ${path} with ${response.status}: ${await response.text()}`,
    );
  }
  return response.json();
}

const here: Call = (method, path, sent) =>
  github(method, `repos/${setting('GITHUB_REPOSITORY')}/${path}`, sent);

const runUrl = () =>
  `${setting('GITHUB_SERVER_URL')}/${setting('GITHUB_REPOSITORY')}/actions/runs/${setting('GITHUB_RUN_ID')}`;

const setOutput = (name: string, value: string) =>
  appendFileSync(setting('GITHUB_OUTPUT'), `${name}=${value}\n`);

/** The only result in a folder. */
function resultIn(folder: string): Result {
  const [file, ...others] = readdirSync(folder);
  if (file === undefined || others.length > 0) throw new Error(`${folder} must have one result`);
  return readResult(readFileSync(join(folder, file), 'utf8'));
}

/** Names the version to compare with. The first night takes the last release. */
async function reference(): Promise<void> {
  const branch = setting('NIGHTLY_BRANCH');
  const file = (await here('GET', `contents/state.json?ref=${branch}`)) as
    | { content: string }
    | undefined;
  const state: State | undefined =
    file && JSON.parse(Buffer.from(file.content, 'base64').toString());
  const latest = (await readPublished())['dist-tags']['latest'];
  setOutput('reference', state?.reference.version ?? latest ?? '');
  setOutput('reported', String(state?.slowdown !== undefined));
}

/** Says whether a second run is needed, and of which version, because `dev` may move on. */
function look(folder: string, isReported: boolean): void {
  const result = resultIn(folder);
  setOutput('dev', candidateOf(result).version);
  setOutput('again', String(needsSecondRun(result, isReported)));
}

async function howFarBehind(commit: string): Promise<Behind | undefined> {
  // Then the page shows the version without a link, and the night still counts.
  if (commit === 'unknown') return undefined;
  const path = `repos/prisma/orm/compare/${commit}...main`;
  const compared = (await github('GET', path)) as
    | { ahead_by: number; commits: { commit: { committer: { date: string } } }[] }
    | undefined;
  if (compared === undefined) throw new Error(`prisma/orm has no commit ${commit}`);
  const since = compared.commits[0]?.commit.committer.date;
  if (since === undefined || Date.now() - Date.parse(since) < BEHIND_FOR_MS) return undefined;
  return { commits: compared.ahead_by, since };
}

function behindIssue(behind: Behind, version: string): Problem {
  return {
    title: 'The nightly run no longer measures the newest Prisma 8',
    body: `${behindNote(behind)} It is still ${version}, although a new \`dev\` should appear in the npm registry soon after each push. So a slowdown in the missing commits stays unseen.

Look at [the workflow that publishes it](${ORM}/actions/workflows/publish.yml). This issue is closed when \`dev\` has caught up.
`,
  };
}

function readNight(file: string): Night {
  const night: Night = JSON.parse(readFileSync(file, 'utf8'));
  if (night.format !== FORMAT) throw new Error(`${file} has format ${night.format}, not ${FORMAT}`);
  return night;
}

/**
 * Judges the night, writes the files of the `nightly` branch, and tells of what is wrong. The night
 * is written first, so that a failure of GitHub can't lose it, and the state last, so that the next
 * night tells what this one couldn't.
 */
async function record(branch: string, firstFolder: string, secondFolder: string): Promise<void> {
  const first = resultIn(firstFolder);
  const second = existsSync(secondFolder) ? resultIn(secondFolder) : undefined;
  const runs = [first, ...(second ? [second] : [])];
  const stateFile = join(branch, 'state.json');
  const before: State = existsSync(stateFile)
    ? JSON.parse(readFileSync(stateFile, 'utf8'))
    : firstState(first);
  const [dev, compared] = [candidateOf(first), referenceOf(first).version];
  if (compared !== before.reference.version) {
    throw new Error(`Compared with ${compared}, but the reference is ${before.reference.version}`);
  }

  const failures: unknown[] = [];
  const ask = <T>(question: Promise<T>): Promise<T | undefined> =>
    question.catch((error) => {
      failures.push(error);
      return undefined;
    });
  const known = before.slowdown?.issue;
  const accepted = await ask(isAccepted(here, known));
  const behind = await ask(howFarBehind(dev.commit));
  const judgement = judge(before, first, second, accepted ?? false);
  const { verdict, state } = judgement;
  const assignee = process.env['NIGHTLY_ASSIGNEE'];

  const night: Night = {
    format: FORMAT,
    first,
    ...(second && { second }),
    verdict,
    ...(behind && { behind }),
  };
  const results = join(branch, 'results');
  mkdirSync(results, { recursive: true });
  const name = `${first.date.replaceAll(':', '-')}.json`;
  writeFileSync(join(results, name), `${JSON.stringify(night)}\n`);
  const nights = readdirSync(results)
    .toSorted()
    .map((file) => readNight(join(results, file)));
  writeFileSync(join(branch, 'README.md'), page(nights, assignee));
  console.log(`${dev.version} against ${compared}: ${verdict}`);
  if (failures.length > 0) throw failures[0];

  let { slowdown } = state;
  if (slowdown) {
    await offerToAccept(here);
    const issue = await tell(here, {
      label: 'nightly-slower',
      known,
      problem: slowdownIssue(judgement, slowdown, runs, runUrl()),
      news: judgement.grew && before.slowdown ? growthNote(before.slowdown, runs) : undefined,
      over: '',
      assignee,
    });
    if (issue !== undefined) slowdown = { ...slowdown, issue };
  } else {
    const over =
      verdict === 'accepted'
        ? `Accepted. From now on, the nightly run compares with ${state.reference.version}.`
        : `The cost is back: \`dev\` (${dev.version}) is not slower than ${compared} any more. [The run](${runUrl()})`;
    await tell(here, { label: 'nightly-slower', known, over });
  }
  await tell(here, {
    label: 'nightly-behind',
    problem: behind && behindIssue(behind, dev.version),
    over: `\`dev\` has caught up: it is ${dev.version}.`,
    assignee,
  });
  const next = { ...state, ...(slowdown && { slowdown }) };
  writeFileSync(stateFile, `${JSON.stringify(next, null, 2)}\n`);
}

/** Tells of jobs that failed. `NEEDS` is what GitHub knows about the jobs before this one. */
async function failed(): Promise<void> {
  const jobs: Record<string, { result: string }> = JSON.parse(setting('NEEDS'));
  const broken = Object.keys(jobs).filter(
    (job) => !['success', 'skipped'].includes(jobs[job]?.result ?? ''),
  );
  const problem = broken.length > 0 && {
    title: 'The nightly run failed',
    body: `The last run failed in ${broken.map((job) => `\`${job}\``).join(' and ')}: [see its log](${runUrl()}). Until this is repaired, a slowdown of Prisma 8 may stay unseen.

A client that answers wrongly fails the run too, so this can be a bug in the newest build of Prisma 8. This issue is closed by the next run that succeeds.
`,
  };
  await tell(here, {
    label: 'nightly-failed',
    problem: problem || undefined,
    over: `[This run](${runUrl()}) succeeded.`,
    assignee: process.env['NIGHTLY_ASSIGNEE'],
  });
}

await main(async () => {
  const [command, ...folders] = process.argv.slice(2);
  const [one = '', two = '', three = ''] = folders;
  if (command === 'reference') await reference();
  else if (command === 'look') look(one, two === 'true');
  else if (command === 'record') await record(one, two, three);
  else if (command === 'failed') await failed();
  else throw new Error('Usage: nightly.ts reference | look | record | failed');
});
