import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, release, totalmem } from 'node:os';
import { join } from 'node:path';
import { output } from './builds.ts';
import { allowedCores } from './tools.ts';

/** The value below which the share `q` of the values lies, between two values where needed. */
export function quantile(values: number[], q: number): number {
  const sorted = values.toSorted((a, b) => a - b);
  const position = (sorted.length - 1) * q;
  const below = sorted[Math.floor(position)] ?? Number.NaN;
  const above = sorted[Math.ceil(position)] ?? Number.NaN;
  return below + (above - below) * (position % 1);
}

const ratios = (values: number[], base: number[]) =>
  values.map((value, round) => value / (base[round] ?? Number.NaN));
const percent = (ratio: number) => (100 * ratio).toFixed(0);

/** The median over all rounds of `values[round] / base[round]`. */
export const share = (values: number[], base: number[]): string =>
  `${percent(quantile(ratios(values, base), 0.5))}%`;

/** The same, with the middle half of the rounds: `94% (91–99)`. */
export function shareAndSpread(values: number[], base: number[]): string {
  const [low, high] = [0.25, 0.75].map((q) => percent(quantile(ratios(values, base), q)));
  return `${share(values, base)} (${low}–${high})`;
}

/** The mean of a build and its copy in each round, which is a steadier base than either. */
export const meanOf = (build: number[], copy: number[]): number[] =>
  build.map((value, round) => (value + (copy[round] ?? Number.NaN)) / 2);

export const baseTitle = (build: string): string =>
  `CPU as a share of the mean of ${build} and its copy: median of the rounds, and their middle half`;

export const noiseNote = (build: string): string =>
  `"${build} (copy)" is the same build as "${build}", so whatever lies between them is noise.`;

/** What to say on a system on which we have not shown that the numbers can be trusted. */
export const systemNote = (platform: string, arch: string): string | undefined =>
  platform === 'linux' && arch === 'x64'
    ? undefined
    : 'We trust these numbers only on Linux with an x64 processor. On ARM, Apple silicon included, two copies of one build differed by up to 26% on one request. Look at the copy in your own table before you believe any other difference.';

export const MACHINE_NOTE =
  'Shares depend on the processor, so tables from two machines agree only roughly. The README says which conclusions hold on both.';

/** A markdown table that is also readable as plain text. */
export function table(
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

/** What a reader needs to judge a result, and to hold it against another. */
export type About = Record<string, string>;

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

export const machine = (): About => ({
  Processor: `${processorName()}, ${process.arch}, ${allowedCores.length} cores`,
  Memory: `${Math.round(totalmem() / 2 ** 30)} GB`,
  'Operating system': `${systemName()}, kernel ${release()}`,
  Node: process.version,
});

export const list = (about: About): string =>
  `${Object.entries(about)
    .map(([name, value]) => `- ${name}: ${value}`)
    .join('\n')}\n`;

/** Keeps every round's samples, so that runs can be combined and quoted. */
export function saveResult(result: object): void {
  const folder = join(output, 'results');
  mkdirSync(folder, { recursive: true });
  const date = new Date().toISOString();
  const file = join(folder, `${date.replaceAll(':', '-')}.json`);
  writeFileSync(file, `${JSON.stringify({ date, ...result }, null, 2)}\n`);
  console.log(`Every round's samples are in ${file}`);
}
