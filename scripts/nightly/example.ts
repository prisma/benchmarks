import type { Result } from '../report.ts';
import { ALL_REQUESTS } from '../requests.ts';

const COMMITS: Record<string, string> = { '8.0.1': 'a'.repeat(40), '8.1.0-dev.2': 'b'.repeat(40) };

/** A result for tests, in which the newest build costs `factors[request]` times the reference. */
export function exampleResult(
  factors: Record<string, number> = {},
  {
    others = ['latest'],
    candidate = 'dev',
    version = '8.1.0-dev.2',
    reference = '8.0.1',
    date = '2026-12-26',
    /** What the newest build costs in each round, on top of the factors. */
    noise = [1, 1, 1],
  } = {},
): Result {
  const names = ['pg', 'prisma7', reference, `${reference} (copy)`, ...others, candidate];
  const cpuOf = (request: string, name: string, noisy: number) => {
    if (name === 'pg') return 25;
    if (name === 'prisma7') return 50;
    return name === candidate ? 100 * noisy * (factors[request] ?? 1) : 100;
  };
  const roundWith = (noisy: number) =>
    Object.fromEntries(
      ALL_REQUESTS.map((request) => [
        request,
        Object.fromEntries(names.map((name) => [name, cpuOf(request, name, noisy)])),
      ]),
    );
  const versionOf = (name: string) =>
    ({ pg: '8.23.1', prisma7: '7.10.1', latest: '8.0.1', [candidate]: version })[name] ?? reference;
  return {
    date: `${date}T02:17:00.000Z`,
    about: { Processor: 'AMD EPYC 7763 64-Core Processor, x64, 2 cores' },
    clients: names.map((name) => {
      const commit = name.startsWith('p') ? undefined : (COMMITS[versionOf(name)] ?? 'unknown');
      return { name, version: versionOf(name), ...(commit && { commit }) };
    }),
    packages: { [reference]: ['arktype@2.2.9', '@ark/util@0.56.9'] },
    rounds: noise.map(roundWith),
  };
}

/** Every request costs `factor` times the reference. */
export const allTimes = (factor: number): Record<string, number> =>
  Object.fromEntries(ALL_REQUESTS.map((request) => [request, factor]));
