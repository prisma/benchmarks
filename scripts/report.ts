import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, release, totalmem } from 'node:os';
import { join } from 'node:path';
import { output } from './builds.ts';
import { ALL_REQUESTS } from './requests.ts';
import { allowedCores, SERVER_FLAGS } from './tools.ts';

/** The name of the row for all requests together. */
const ALL = 'all ten';

/** The value below which the share `q` of the values lies, between two values where needed. */
export function quantile(values: number[], q: number): number {
  const sorted = values.toSorted((a, b) => a - b);
  const position = (sorted.length - 1) * q;
  const below = sorted[Math.floor(position)] ?? Number.NaN;
  const above = sorted[Math.ceil(position)] ?? Number.NaN;
  return below + (above - below) * (position % 1);
}

/** Node's CPU time per request in µs, by request, and then by client. */
export type Round = Record<string, Record<string, number>>;

export interface Measured {
  readonly name: string;
  readonly version: string;
  /** The commit of prisma/orm, for Prisma 8. */
  readonly commit?: string | undefined;
}

/** What a run leaves behind, from which its report is made. */
export interface Result {
  readonly date: string;
  readonly about: Record<string, string>;
  /** `pg`, Prisma 7, the first build of Prisma 8 twice, and the other builds. */
  readonly clients: readonly Measured[];
  /** All packages that each build of Prisma 8 got, as `name@version`. */
  readonly packages: Record<string, readonly string[]>;
  readonly rounds: readonly Round[];
}

const percent = (ratio: number) => `${(100 * ratio).toFixed(0)}%`;

/** A client's CPU time in each round, as a share of the mean of the clients in `base`. */
export function sharesOf(
  rounds: readonly Round[],
  request: string,
  client: string,
  base: readonly string[],
): number[] {
  return rounds.map((round) => {
    const cpu = (name: string) => round[request]?.[name] ?? Number.NaN;
    return cpu(client) / (base.reduce((sum, name) => sum + cpu(name), 0) / base.length);
  });
}

/** CPU time as a share of a base: the median of the rounds. */
export interface Cost {
  readonly requests: Record<string, number>;
  /**
   * The geometric mean of the requests, in which each counts alike. The sum of their times would
   * mostly show the two that read 500 rows.
   */
  readonly overall: number;
}

export function costOf(rounds: readonly Round[], client: string, base: readonly string[]): Cost {
  const requests = Object.keys(rounds[0] ?? {}).map((request): [string, number] => [
    request,
    quantile(sharesOf(rounds, request, client, base), 0.5),
  ]);
  const logs = requests.reduce((sum, [, share]) => sum + Math.log(share), 0);
  return { requests: Object.fromEntries(requests), overall: Math.exp(logs / requests.length) };
}

/** What to say on a system on which we have not shown that the numbers can be trusted. */
export const systemNote = (platform: string): string | undefined =>
  platform === 'linux'
    ? undefined
    : 'We trust these numbers only on Linux. On the virtual Macs that we tried, two copies of one build differed by up to 11% on one request. Look at the copy in your own table before you believe any other difference.';

const MACHINE_NOTE =
  'Shares depend on the processor, so tables from two machines agree only roughly. The README says which conclusions hold on both.';
const ALL_NOTE = `"all ten" is the geometric mean of the rows above it, so that each request counts alike.`;

/** A markdown table that is also readable as plain text. */
function table(
  title: string,
  rows: string[],
  columns: string[],
  cell: (row: string, column: string) => string,
): string {
  const line = ([name = '', ...cells]: string[]) =>
    `| ${name.padEnd(26)} | ${cells.map((value) => value.padStart(14)).join(' | ')} |`;
  return [
    title,
    '',
    line(['', ...columns]),
    `|---|${'---:|'.repeat(columns.length)}`,
    ...rows.map((row) => line([row, ...columns.map((column) => cell(row, column))])),
    '',
  ].join('\n');
}

/** The system as people call it, such as `Ubuntu 24.04.3 LTS`. */
function systemName(): string {
  if (process.platform === 'darwin') {
    const { stdout } = spawnSync('sw_vers', ['--productVersion'], { encoding: 'utf8' });
    return `macOS ${stdout?.trim()}`;
  }
  const file = '/etc/os-release';
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  return /^PRETTY_NAME="?([^"\n]+)/m.exec(text)?.[1] ?? 'Linux';
}

/** Node doesn't know the name of an ARM processor on Linux, and `lscpu` does. */
function processorName(): string {
  const model = cpus()[0]?.model.trim();
  if (model && model !== 'unknown') return model;
  const { stdout } = spawnSync('lscpu', { encoding: 'utf8' });
  return /^Model name:\s*(.+)$/m.exec(stdout ?? '')?.[1] ?? 'unknown';
}

/** What a reader needs to know of the machine to hold a result against another. */
export const machine = (): Record<string, string> => ({
  Processor: `${processorName()}, ${process.arch}, ${allowedCores.length} cores`,
  Memory: `${Math.round(totalmem() / 2 ** 30)} GB`,
  'Operating system': `${systemName()}, kernel ${release()}`,
  Node: process.version,
  'Flags of the measured servers': SERVER_FLAGS.join(' '),
});

/** The whole report, as markdown that is also readable as plain text. */
export function reportOf({ about, clients, rounds }: Result): string {
  const columns = clients.map(({ name }) => name);
  const requests = Object.keys(rounds[0] ?? {});
  const [, , build = '', copy = ''] = columns;
  const shares = (title: string, base: string[], spread = false) => {
    const costs = new Map(columns.map((column) => [column, costOf(rounds, column, base)]));
    // The mean of a few requests is another number, which nobody should hold against ours.
    const rows = requests.length === ALL_REQUESTS.length ? [...requests, ALL] : requests;
    return table(title, rows, columns, (request, column) => {
      const cost = costs.get(column);
      if (request === ALL) return percent(cost?.overall ?? Number.NaN);
      const share = percent(cost?.requests[request] ?? Number.NaN);
      if (!spread) return share;
      const each = sharesOf(rounds, request, column, base);
      const [low, high] = [0.25, 0.75].map((q) => percent(quantile(each, q)).slice(0, -1));
      return `${share} (${low}–${high})`;
    });
  };
  const lowest = (request: string, column: string) =>
    Math.min(...rounds.map((round) => round[request]?.[column] ?? Number.NaN)).toFixed(0);
  const described = Object.entries(about).map(([name, value]) => `- ${name}: ${value}`);
  return [
    `${described.join('\n')}\n`,
    table('Node CPU per request in µs, lowest round', requests, columns, lowest),
    shares('Node CPU as a share of pg, median of the rounds', ['pg']),
    shares('Node CPU as a share of prisma7, median of the rounds', ['prisma7']),
    shares(
      `Node CPU as a share of the mean of ${build} and its copy: median of the rounds, and their middle half`,
      [build, copy],
      true,
    ),
    `"${copy}" is the same build as "${build}", so whatever lies between them is noise.`,
    ...(requests.length === ALL_REQUESTS.length ? ['', ALL_NOTE] : []),
    '',
    MACHINE_NOTE,
  ].join('\n');
}

/** Keeps the result, so that runs can be combined and quoted. */
export function saveResult(result: Result): string {
  const folder = join(output, 'results');
  mkdirSync(folder, { recursive: true });
  const file = join(folder, `${result.date.replaceAll(':', '-')}.json`);
  writeFileSync(file, `${JSON.stringify(result)}\n`);
  return file;
}
