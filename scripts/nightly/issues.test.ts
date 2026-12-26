import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allTimes, exampleResult } from './example.ts';
import { type Call, isAccepted, slowdownIssue, tell } from './issues.ts';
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

test('the issue about a slowdown says how much, since when, and how to see it oneself', () => {
  const first = exampleResult({ ...allTimes(1.05), loop: 1.2 });
  const second = exampleResult(
    { ...allTimes(1.05), loop: 1.2 },
    { others: [], candidate: '8.1.0-dev.2' },
  );
  const { state } = judge(firstState(first), first, second, false);
  assert.ok(state.slowdown);
  const { title, body } = slowdownIssue(state.slowdown, first, second, 'https://example.com/run');
  assert.match(title, /6% more CPU time/);
  assert.match(body, /\| loop +\| +120\.0% \| +120\.0% \|/);
  assert.match(body, /compare\/a{40}\.\.\.b{40}/);
  assert.match(body, /pnpm compare 8\.0\.1 8\.1\.0-dev\.2/);
  assert.match(body, /`accepted`/);
});
