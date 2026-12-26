import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allTimes, exampleResult } from './example.ts';
import { type Call, growthNote, isAccepted, slowdownIssue, tell } from './issues.ts';
import { firstState, judge } from './judge.ts';

interface Issue {
  number: number;
  state: string;
  title: string;
  body: string;
  labels: { name: string }[];
  assignees: string[];
}

/** As much of GitHub's issues as this uses. */
function fakeGitHub() {
  const issues: Issue[] = [];
  const comments: string[] = [];
  const call: Call = async (method, path, sent = {}) => {
    const number = Number(/^issues\/(\d+)/.exec(path)?.[1]);
    const issue = issues.find((each) => each.number === number);
    if (method === 'GET' && path.startsWith('issues?')) {
      const label = new URLSearchParams(path.split('?')[1]).get('labels');
      return issues.filter(
        ({ state, labels }) => state === 'open' && labels.some(({ name }) => name === label),
      );
    }
    if (method === 'GET') return issue;
    if (path === 'labels') return undefined;
    if (path === 'issues') {
      const labels = (sent['labels'] as string[]).map((name) => ({ name }));
      const created = { assignees: [], ...sent, number: issues.length + 1, state: 'open', labels };
      issues.push(created as unknown as Issue);
      return created;
    }
    if (path.endsWith('/comments')) comments.push(String(sent['body']));
    else Object.assign(issue ?? {}, sent);
    return issue;
  };
  return { issues, comments, call };
}

const problem = { title: 'Slower', body: 'By 5%' };
const over = 'It is over.';

test('a problem opens one issue, and later nights only update it', async () => {
  const { issues, comments, call } = fakeGitHub();
  const number = await tell(call, { label: 'nightly-slower', problem, over });
  assert.equal(number, 1);
  const worse = { ...problem, body: 'By 6%' };
  assert.equal(await tell(call, { label: 'nightly-slower', problem: worse, over }), 1);
  assert.equal(issues.length, 1);
  assert.equal(issues[0]?.body, 'By 6%');
  assert.deepEqual(comments, []);
});

test('the issue is closed with a comment when the problem is over, once', async () => {
  const { issues, comments, call } = fakeGitHub();
  await tell(call, { label: 'nightly-slower', problem, over });
  await tell(call, { label: 'nightly-slower', over });
  await tell(call, { label: 'nightly-slower', over });
  assert.equal(issues[0]?.state, 'closed');
  assert.deepEqual(comments, [over]);
});

test('an issue that somebody closed opens again while its problem lasts', async () => {
  const { issues, comments, call } = fakeGitHub();
  const known = await tell(call, { label: 'nightly-slower', problem, over });
  Object.assign(issues[0] ?? {}, { state: 'closed' });
  await tell(call, { label: 'nightly-slower', known, problem, over });
  assert.equal(issues.length, 1);
  assert.equal(issues[0]?.state, 'open');
  assert.match(comments[0] ?? '', /still/);
});

test('without the setting nobody is assigned', async () => {
  const { issues, call } = fakeGitHub();
  await tell(call, { label: 'nightly-slower', problem, over, assignee: '' });
  await tell(call, { label: 'nightly-failed', problem, over, assignee: 'somebody' });
  assert.deepEqual(
    issues.map(({ assignees }) => assignees),
    [[], ['somebody']],
  );
});

test('only the label accepts a slowdown, and closing the issue does not', async () => {
  const { issues, call } = fakeGitHub();
  const number = await tell(call, { label: 'nightly-slower', problem, over });
  Object.assign(issues[0] ?? {}, { state: 'closed' });
  assert.equal(await isAccepted(call, number), false);
  issues[0]?.labels.push({ name: 'accepted' });
  assert.equal(await isAccepted(call, number), true);
  assert.equal(await isAccepted(call, undefined), false);
});

test('news about an open issue is a comment, because an update reaches nobody', async () => {
  const { comments, call } = fakeGitHub();
  await tell(call, { label: 'nightly-slower', problem, over });
  await tell(call, { label: 'nightly-slower', problem, over, news: 'Slower again' });
  assert.deepEqual(comments, ['Slower again']);
});

const twice = (one: Record<string, number>, two: Record<string, number>, version?: string) => {
  const candidate = version ?? '8.1.0-dev.2';
  return [
    exampleResult(one, { version: candidate }),
    exampleResult(two, { others: [], candidate, version: candidate }),
  ] as const;
};
const issueAfter = (runs: ReturnType<typeof twice>, state = firstState(runs[0])) => {
  const judgement = judge(state, ...runs, false);
  assert.ok(judgement.state.slowdown);
  const issue = slowdownIssue(judgement, judgement.state.slowdown, runs, 'https://example.com/run');
  return { ...issue, state: judgement.state };
};

test('the issue about a slowdown says how much, since when, and how to see it oneself', () => {
  const factors = { ...allTimes(1.05), loop: 1.2 };
  const { title, body } = issueAfter(twice(factors, factors));
  assert.match(title, /6% more CPU time than 8\.0\.1/);
  assert.match(body, /\| loop +\| +120\.0% \| +120\.0% \|/);
  assert.match(body, /compare\/a{40}\.\.\.b{40}/);
  assert.match(body, /pnpm compare 8\.0\.1 8\.1\.0-dev\.2/);
  assert.match(body, /`accepted`/);
});

test('a build that was fine on an earlier night is not compared with itself', () => {
  const runs = twice(allTimes(1.05), allTimes(1.05));
  const { state } = judge(firstState(runs[0]), exampleResult(), undefined, false);
  const { body } = issueAfter(runs, state);
  assert.match(body, /On an earlier night the same build was clearly not slower/);
  assert.doesNotMatch(body, /compare\//);
});

test('the title names only what both runs found', () => {
  const { title } = issueAfter(twice({ loop: 1.2, order: 1.12 }, { order: 1.12 }));
  assert.match(title, /12% more CPU time on `order` than/);
  assert.doesNotMatch(title, /loop/);
});

test('a night that confirms nothing says so, and claims no repair', () => {
  const { state } = issueAfter(twice(allTimes(1.045), allTimes(1.045)));
  const { title, body, keepTitle } = issueAfter(twice(allTimes(1.045), allTimes(1.029)), state);
  assert.match(title, /not confirmed tonight, and not clearly repaired/);
  assert.doesNotMatch(`${title}${body}`, /partly/);
  assert.match(body, /102\.9%/);
  assert.match(body, /then takes 8\.1\.0-dev\.2 as the reference/);
  assert.equal(keepTitle, false);
});

test('a night without a second run keeps the title, and says that it was measured once', async () => {
  const runs = twice(allTimes(1.08), allTimes(1.08));
  const { state, ...before } = issueAfter(runs);
  const judgement = judge(state, runs[0], undefined, false);
  assert.ok(judgement.state.slowdown);
  const once = slowdownIssue(judgement, judgement.state.slowdown, [runs[0]], 'https://x.example');
  assert.match(once.body, /Measured only once tonight/);
  const { issues, call } = fakeGitHub();
  await tell(call, { label: 'nightly-slower', problem: before, over });
  await tell(call, { label: 'nightly-slower', problem: once, over });
  assert.equal(issues[0]?.title, before.title);
  assert.equal(issues[0]?.body, once.body);
});

test('the note on a further slowdown says what it was before, and where to look', () => {
  const { state } = issueAfter(twice(allTimes(1.05), allTimes(1.05)));
  assert.ok(state.slowdown);
  const worse = { ...allTimes(1.09), order: 1.3 };
  const note = growthNote(state.slowdown, twice(worse, worse, '8.1.0-dev.4'));
  assert.match(note, /now takes 110\.9%.* It was 105\.0% with 8\.1\.0-dev\.2/);
  assert.match(note, /`order` grew most, from 105\.0% to 130\.0%/);
  assert.match(note, /between 8\.1\.0-dev\.2 and 8\.1\.0-dev\.4/);
});
