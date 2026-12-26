import { costOf, type Result } from '../report.ts';
import type { Verdict } from './judge.ts';
import { buildIn, costOfCandidate, namesIn } from './result.ts';

/** How far `dev` is behind `main` of prisma/orm. */
export interface Behind {
  readonly commits: number;
  /** When the oldest commit that `dev` doesn't have reached `main`. */
  readonly since: string;
}

/** What is kept of one night. */
export interface Night {
  readonly first: Result;
  /** The second run, on another machine, if the first one made it necessary. */
  readonly second?: Result;
  readonly verdict: Verdict;
  readonly behind?: Behind;
}

export const ORM = 'https://github.com/prisma/orm';

const MEANING: Record<Verdict, string> = {
  same: 'as before',
  slower: '**slower**',
  faster: 'faster, new reference',
  repaired: 'as before again',
  accepted: 'slower cost accepted, new reference',
  unsure: 'not confirmed',
};

export const exact = (share: number): string => `${(100 * share).toFixed(1)}%`;
const rough = (share: number): string => `${(100 * share).toFixed(0)}%`;

export const row = (cells: string[]): string => `| ${cells.join(' | ')} |`;

const versionLink = ({ version, commit }: { version: string; commit: string }) =>
  commit === 'unknown' ? version : `[${version}](${ORM}/commit/${commit})`;

/** The processor without the number of its cores. */
const processorOf = ({ about }: Result) => (about['Processor'] ?? 'unknown').split(',')[0] ?? '';

export function behindNote({ commits, since }: Behind): string {
  return `\`dev\` is behind \`main\` of prisma/orm: ${commits} commits are missing, the oldest since ${since.slice(0, 10)}.`;
}

function lastNight({ first, second, behind }: Night): string {
  const { candidate, reference } = namesIn(first);
  const costs = [
    { title: 'the reference', show: exact, cost: costOfCandidate(first) },
    ...(second
      ? [{ title: 'the same, second run', show: exact, cost: costOfCandidate(second) }]
      : []),
    { title: 'Prisma 7', show: rough, cost: costOf(first.rounds, candidate, ['prisma7']) },
    { title: '`pg`', show: rough, cost: costOf(first.rounds, candidate, ['pg']) },
  ];
  const requests = Object.keys(costs[0]?.cost.requests ?? {});
  const line = (title: string, of: (cost: (typeof costs)[number]['cost']) => number) =>
    row([title.padEnd(9), ...costs.map(({ show, cost }) => show(of(cost)).padStart(8))]);
  return [
    `\`dev\` was ${versionLink(buildIn(first, candidate))}, and the reference ${versionLink(buildIn(first, reference))}. It ran on ${processorOf(first)} with Node ${first.about['Node'] ?? 'unknown'}.`,
    ...(behind ? ['', `**${behindNote(behind)}** So this is not the cost of \`main\`.`] : []),
    '',
    "Node's CPU time per request with `dev`, as a share of:",
    '',
    row(['', ...costs.map(({ title }) => title)]),
    `|---|${'---:|'.repeat(costs.length)}`,
    ...requests.map((request) =>
      line(request, ({ requests: each }) => each[request] ?? Number.NaN),
    ),
    line('all ten', ({ overall }) => overall),
  ].join('\n');
}

function oneLine({ first, verdict, behind }: Night): string {
  const { candidate, reference } = namesIn(first);
  return row([
    first.date.slice(0, 10),
    `${versionLink(buildIn(first, candidate))}${behind ? ' (behind `main`)' : ''}`,
    buildIn(first, reference).version,
    exact(costOfCandidate(first).overall),
    rough(costOf(first.rounds, candidate, ['prisma7']).overall),
    rough(costOf(first.rounds, candidate, ['pg']).overall),
    MEANING[verdict],
    processorOf(first),
  ]);
}

/** The page that shows the last night and the course over time. `nights` begins with the oldest. */
export function page(nights: Night[]): string {
  const last = nights.at(-1);
  if (last === undefined) throw new Error('There is no night to show');
  return `# What a Prisma 8 call costs, night by night

A workflow of this repository measures the newest build of Prisma 8 every night and writes this page. [The README on \`main\`](../main/README.md) explains the ten requests and how they are measured.

- **\`dev\`** is the newest build of \`main\` of [prisma/orm](${ORM}).
- **The reference** is the one version that every \`dev\` is compared with. It stays the same until a build is faster, or until somebody accepts a slower one. The share of the reference is the column to follow over time.
- The shares of Prisma 7 and \`pg\` also depend on the processor, which differs from night to night.

## The last night: ${last.first.date.slice(0, 10)}

${lastNight(last)}

## Every night

Shares are over all ten requests.

${row(['Night', '`dev`', 'Reference', 'Share of the reference', 'Share of Prisma 7', 'Share of `pg`', 'Judged', 'Processor'])}
|---|---|---|---:|---:|---:|---|---|
${nights.toReversed().map(oneLine).join('\n')}

Every round's samples are in [\`results\`](results).
`;
}
