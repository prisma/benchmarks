import type { Result } from '../report.ts';
import { LIMITS, type State, type Version } from './judge.ts';
import { exact, ORM, row } from './page.ts';
import { buildIn, costOfCandidate, namesIn } from './result.ts';

/** Calls GitHub's API for this repository. An issue that doesn't exist is `undefined`. */
export type Call = (
  method: string,
  path: string,
  sent?: Record<string, unknown>,
) => Promise<unknown>;

const ACCEPTED = 'accepted';

interface Issue {
  readonly number: number;
  readonly state: string;
  readonly labels: readonly { readonly name: string }[];
}

export interface Problem {
  readonly title: string;
  readonly body: string;
}

const get = async (call: Call, number: number | undefined) =>
  number === undefined ? undefined : ((await call('GET', `issues/${number}`)) as Issue | undefined);

/**
 * Keeps one issue for one kind of problem: opens it, updates it without a new message while the
 * problem lasts, and closes it when there is none. `known` finds an issue that somebody closed.
 * Returns the number of an open issue.
 */
export async function tell(
  call: Call,
  about: {
    readonly label: string;
    readonly problem?: Problem | undefined;
    /** What to say when the problem is over. */
    readonly over: string;
    readonly known?: number | undefined;
    readonly assignee?: string | undefined;
  },
): Promise<number | undefined> {
  const { label, problem, over, known, assignee } = about;
  const [open] = (await call('GET', `issues?state=open&labels=${label}`)) as Issue[];
  const issue = (await get(call, known)) ?? open;
  const comment = (body: string) => call('POST', `issues/${issue?.number}/comments`, { body });
  if (problem === undefined) {
    if (issue?.state === 'open') {
      await comment(over);
      await call('PATCH', `issues/${issue.number}`, { state: 'closed' });
    }
    return undefined;
  }
  if (issue === undefined) {
    const { number } = (await call('POST', 'issues', { ...problem, labels: [label] })) as Issue;
    // Afterwards, because GitHub refuses a new issue whose assignee doesn't exist.
    if (assignee) await call('POST', `issues/${number}/assignees`, { assignees: [assignee] });
    return number;
  }
  if (issue.state !== 'open') await comment('Open again, because the problem is still there.');
  await call('PATCH', `issues/${issue.number}`, { ...problem, state: 'open' });
  return issue.number;
}

export async function isAccepted(call: Call, number: number | undefined): Promise<boolean> {
  const issue = await get(call, number);
  return issue?.labels.some(({ name }) => name === ACCEPTED) ?? false;
}

/** Makes the label, so that people can choose it. */
export const offerToAccept = (call: Call): Promise<unknown> =>
  call('POST', 'labels', {
    name: ACCEPTED,
    color: 'fbca04',
    description: 'The nightly run takes the slower cost as the new reference',
  });

const commits = (from: Version, to: Version): string =>
  from.commit === 'unknown' || to.commit === 'unknown'
    ? `${from.version} and ${to.version}`
    : `[${from.version} and ${to.version}](${ORM}/compare/${from.commit}...${to.commit})`;

export function slowdownIssue(
  { since, first: began, before }: NonNullable<State['slowdown']>,
  first: Result,
  second: Result,
  run: string,
): Problem {
  const { reference, candidate } = namesIn(first);
  const [from, to] = [buildIn(first, reference), buildIn(first, candidate)];
  const costs = [first, second].map(costOfCandidate);
  const lines = Object.keys(costs[0]?.requests ?? {}).map((request) =>
    row([
      request.padEnd(9),
      ...costs.map(({ requests }) => exact(requests[request] ?? Number.NaN).padStart(7)),
    ]),
  );
  const more = Math.round(
    costs.reduce((sum, { overall }) => sum + 100 * (overall - 1), 0) / costs.length,
  );
  // One request can be much slower while all ten together are not.
  const worst = Object.keys(costs[0]?.requests ?? {}).toSorted(
    (a, b) => (costs[0]?.requests[b] ?? 0) - (costs[0]?.requests[a] ?? 0),
  )[0];
  const what = more >= 3 ? `takes ${more}% more CPU time` : `takes more CPU time on \`${worst}\``;
  return {
    title: `Prisma 8 got slower: \`dev\` ${what} than ${from.version}`,
    body: `The nightly run measured \`dev\` (${to.version}) against the reference version ${from.version}, twice, on two machines. Both times the difference was over the limit, which is ${LIMITS}.

Node's CPU time per request, as a share of the reference:

| | first run | second run |
|---|---:|---:|
${lines.join('\n')}
${row(['all ten  ', ...costs.map(({ overall }) => exact(overall).padStart(7))])}

- It was first seen on ${since}. The step over the limit is between ${commits(before, began)}. If the cost grew slowly, only its last part is there.
- To see it yourself: \`pnpm compare ${from.version} ${to.version}\`
- [The last run](${run}), and [every night](../blob/nightly/README.md)

## What to do

- **Repair it.** The nightly run closes this issue when the cost is back.
- **Or accept it,** if it is worth its cost: add the label \`${ACCEPTED}\`. The next nightly run then compares with ${to.version}, or with a later version if this text names one by then, and closes this issue.

Closing this issue accepts nothing. It opens again while \`dev\` is slower.
`,
  };
}
