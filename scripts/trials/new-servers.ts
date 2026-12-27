import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../builds.ts';
import { quantile, type Round } from '../report.ts';
import { ALL_REQUESTS, WRITES } from '../requests.ts';

/** One server of each client, followed on one machine: the CPU time per request in every turn. */
interface Run {
  readonly turns: Round[];
}

// Prints the README's table of what a server costs from its start until its cost is level.
const folder = join(root, 'trials/new-servers');
const runs = readdirSync(folder).map(
  (file): Run => JSON.parse(readFileSync(join(folder, file), 'utf8')),
);

/** In one turn, a server gets 0.6 seconds of load with each of the ten requests. */
const PHASES: [string, number, number][] = [
  ['the first 6 seconds', 0, 1],
  ['6 to 12 seconds', 1, 2],
  ['12 to 30 seconds', 2, 5],
  ['30 to 54 seconds', 5, 9],
  ['level, after 3.5 to 4.5 minutes', 35, 45],
];
const LEVEL = [35, 45] as const;

const median = (values: number[]) => quantile(values, 0.5);
const geometricMean = (values: number[]) =>
  Math.exp(values.reduce((sum, value) => sum + Math.log(value), 0) / values.length);
const percent = (share: number) => `${(100 * share).toFixed(0)}%`;

const cost = ({ turns }: Run, request: string, client: string, from: number, to: number) =>
  median(turns.slice(from, to).map((turn) => turn[request]?.[client] ?? Number.NaN));

/** The median of the machines, of the mean over the requests. */
const overMachines = (requests: string[], share: (run: Run, request: string) => number) =>
  percent(median(runs.map((run) => geometricMean(requests.map((request) => share(run, request))))));

const ofItsLevel = (client: string, from: number, to: number) =>
  overMachines(
    ALL_REQUESTS,
    (run, request) => cost(run, request, client, from, to) / cost(run, request, client, ...LEVEL),
  );

/** Prisma 8.0.1 as a share of Prisma 7, worked out in every turn. */
const ofPrisma7 = (requests: string[], from: number, to: number) =>
  overMachines(requests, ({ turns }, request) =>
    median(
      turns
        .slice(from, to)
        .map(
          (turn) => (turn[request]?.['8.0.1'] ?? Number.NaN) / (turn[request]?.['prisma7'] ?? 0),
        ),
    ),
  );

console.log(
  '| Load so far | `pg` | Prisma 7 | Prisma 8.0.1 | Prisma 8.0.1 as a share of Prisma 7 | The same for the three writes |',
);
console.log('|---|---:|---:|---:|---:|---:|');
for (const [phase, from, to] of PHASES) {
  const cells = [
    ...['pg', 'prisma7', '8.0.1'].map((client) => ofItsLevel(client, from, to)),
    ofPrisma7(ALL_REQUESTS, from, to),
    ofPrisma7(WRITES, from, to),
  ];
  console.log(`| ${phase} | ${cells.join(' | ')} |`);
}
