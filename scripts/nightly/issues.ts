import type { Cost, Result } from '../report.ts';
import {
  candidateOf,
  HALF_LIMITS,
  type Judgement,
  LIMITS,
  meanCost,
  referenceOf,
  type Slowdown,
  type Version,
} from './judge.ts';
import { exact, ORM, row } from './page.ts';
import { costOfCandidate } from './result.ts';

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
  /** Leave the title of an issue that exists as it is. */
  readonly keepTitle?: boolean;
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
    /** What to say about a problem that got worse, because an update alone reaches nobody. */
    readonly news?: string | undefined;
    readonly known?: number | undefined;
    readonly assignee?: string | undefined;
  },
): Promise<number | undefined> {
  const { label, problem, over, news, known, assignee } = about;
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
  const { title, body } = problem;
  if (issue === undefined) {
    const { number } = (await call('POST', 'issues', { title, body, labels: [label] })) as Issue;
    // Afterwards, because GitHub refuses a new issue whose assignee doesn't exist.
    if (assignee) await call('POST', `issues/${number}/assignees`, { assignees: [assignee] });
    return number;
  }
  if (issue.state !== 'open') await comment('Open again, because the problem is still there.');
  await call('PATCH', `issues/${issue.number}`, {
    ...(!problem.keepTitle && { title }),
    body,
    state: 'open',
  });
  if (news) await comment(news);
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
    ? `between ${from.version} and ${to.version}`
    : `[between ${from.version} and ${to.version}](${ORM}/compare/${from.commit}...${to.commit})`;

const more = (share: number) => `${(100 * (share - 1)).toFixed(0)}% more CPU time`;

/** Names only what both runs found, and not what one of them did. */
function titleOf({ verdict, slower }: Judgement, cost: Cost, reference: Version): string {
  if (verdict === 'unconfirmed') {
    return 'Prisma 8 got slower: not confirmed tonight, and not clearly repaired';
  }
  const found = slower.overall
    ? more(cost.overall)
    : slower.requests
        .map((name) => `${more(cost.requests[name] ?? Number.NaN)} on \`${name}\``)
        .join(' and ');
  return `Prisma 8 got slower: \`dev\` takes ${found} than ${reference.version}`;
}

function whereItBegan({ before, first }: Slowdown): string {
  if (before.version === first.version) {
    return 'On an earlier night the same build was clearly not slower. So look first at what differs between the two nights, such as the processor and the packages by others.';
  }
  return `The last build before that which was clearly not slower was ${before.version}. The cause is ${commits(before, first)}, unless the cost grew slowly over a longer time.`;
}

/** What is true tonight about a slowdown that was reported, or has to be. */
export function slowdownIssue(
  judgement: Judgement,
  slowdown: Slowdown,
  runs: readonly Result[],
  run: string,
): Problem {
  const [first] = runs;
  if (first === undefined) throw new Error('There is no run to report');
  const [from, to] = [referenceOf(first), candidateOf(first)];
  const costs = runs.map(costOfCandidate);
  const lines = Object.keys(costs[0]?.requests ?? {}).map((request) =>
    row([
      request.padEnd(9),
      ...costs.map(({ requests }) => exact(requests[request] ?? Number.NaN).padStart(7)),
    ]),
  );
  const isConfirmed = judgement.verdict === 'slower';
  const measured = isConfirmed
    ? `The nightly run measured \`dev\` (${to.version}) against the reference version ${from.version}, twice, on two machines. Both times the difference was over the limit, which is ${LIMITS}.`
    : `${runs.length > 1 ? `**Not confirmed tonight.** The nightly run measured \`dev\` (${to.version}) twice, and it wasn't over the limit both times.` : `**Measured only once tonight,** because the second run gave no result. So nothing is confirmed about \`dev\` (${to.version}).`} The limit is ${LIMITS}. It isn't clearly repaired either, which would be within ${HALF_LIMITS}.`;
  return {
    title: titleOf(judgement, meanCost(costs), from),
    keepTitle: !isConfirmed && runs.length < 2,
    body: `${measured}

Node's CPU time per request, as a share of the reference, ${from.version}:

${row(['', ...['first run', 'second run'].slice(0, runs.length)])}
|---|${'---:|'.repeat(runs.length)}
${lines.join('\n')}
${row(['all ten  ', ...costs.map(({ overall }) => exact(overall).padStart(7))])}

- It was first confirmed on ${slowdown.since}, in ${slowdown.first.version}. ${whereItBegan(slowdown)}
- To see it yourself: \`pnpm compare ${from.version} ${to.version}\`
- [The last run](${run}), and [every night](../blob/nightly/README.md)

## What to do

- **Repair it.** The nightly run closes this issue when the cost is within ${HALF_LIMITS}.
- **Or accept it,** if it is worth its cost: add the label \`${ACCEPTED}\`. The next nightly run then takes ${to.version} as the reference, or the version that this text names by then, and closes this issue.

Closing this issue accepts nothing. It opens again while the slowdown lasts.
`,
  };
}

/** What to say when a further slowdown came on top. */
export function growthNote(before: Slowdown, runs: readonly Result[]): string {
  const { told } = before;
  const cost = meanCost(runs.map(costOfCandidate));
  const worst = Object.keys(cost.requests).toSorted(
    (a, b) => grown(cost, told.cost, b) - grown(cost, told.cost, a),
  )[0];
  const [first] = runs;
  if (first === undefined || worst === undefined) throw new Error('There is no run to report');
  const to = candidateOf(first);
  return `**It got slower again.** Over all ten requests, \`dev\` (${to.version}) now takes ${exact(cost.overall)} of the reference's CPU time. It was ${exact(told.cost.overall)} with ${told.version}. \`${worst}\` grew most, from ${exact(told.cost.requests[worst] ?? Number.NaN)} to ${exact(cost.requests[worst] ?? Number.NaN)}. The cause is ${commits(told, to)}.`;
}

const grown = (cost: Cost, before: Cost, name: string) =>
  (cost.requests[name] ?? 0) - (before.requests[name] ?? 0);
