import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../builds.ts';
import { firstState, judge } from '../nightly/judge.ts';
import type { Measured, Result } from '../report.ts';

/**
 * Judges servers with a planted slowdown as the nightly run would judge a new build: each two of the
 * eight machines as the first and the second run of one night.
 */

const load = (folder: string) =>
  readdirSync(join(root, folder)).map(
    (file): Result => JSON.parse(readFileSync(join(root, folder, file), 'utf8')),
  );

/** The same samples, as if a night had compared `candidate` with `reference` and its copy. */
function asNight(result: Result, reference: string, copy: string, candidate: string): Result {
  const build = (name: string, version: string): Measured => ({ name, version, commit: 'unknown' });
  return {
    ...result,
    clients: [
      ...result.clients.slice(0, 2),
      build('reference', '8.0.1'),
      build('reference (copy)', '8.0.1'),
      build('candidate', '8.1.0-dev.1'),
    ],
    rounds: result.rounds.map((round) =>
      Object.fromEntries(
        Object.entries(round).map(([request, costs]) => {
          const of = (name: string) => costs[name] ?? Number.NaN;
          return [
            request,
            {
              pg: of('pg'),
              prisma7: of('prisma7'),
              reference: of(reference),
              'reference (copy)': of(copy),
              candidate: of(candidate),
            },
          ];
        }),
      ),
    ),
  };
}

/** How many pairs of runs got the verdict. */
function count(nights: Result[], verdict: 'slower' | 'faster'): string {
  const pairs = nights.flatMap((first, i) => nights.slice(i + 1).map((second) => [first, second]));
  const found = pairs.filter(
    ([first, second]) =>
      first && judge(firstState(first), first, second, false).verdict === verdict,
  );
  return `${found.length} of ${pairs.length}`;
}

const planted = load('trials/planted-slowdowns');
const plants = planted[0]?.clients.map(({ name }) => name).filter((name) => name.includes(':'));
console.log('Pairs in which a planted slowdown was found:');
for (const plant of plants ?? []) {
  const nights = planted.map((result) => asNight(result, '8.0.1', '8.0.1 (copy)', plant));
  console.log(`  ${plant.padEnd(10)} ${count(nights, 'slower')}`);
}

console.log('Pairs in which 8.0.1 was found faster than a server with a slowdown on one request:');
for (const plant of ['loop:0.12', 'order:0.12']) {
  const nights = planted.map((result) => asNight(result, plant, plant, '8.0.1'));
  console.log(`  ${plant.padEnd(10)} ${count(nights, 'faster')}`);
}

const copies = load('reference-runs').flatMap((result) => [
  asNight(result, '8.0.1', '8.0.1', '8.0.1 (copy)'),
  asNight(result, '8.0.1 (copy)', '8.0.1 (copy)', '8.0.1'),
]);
console.log('False alarms with two copies of one build, in the reference runs:');
console.log(`  slower     ${count(copies, 'slower')}\n  faster     ${count(copies, 'faster')}`);
