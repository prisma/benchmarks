import { type Cost, costOf, type Measured, type Result } from '../report.ts';
import { ALL_REQUESTS } from '../requests.ts';

const VERSION = /^\d+\.\d+\.\d+(-[a-z]+\.\d+)?$/;

function requireThat(holds: boolean, what: string): asserts holds {
  if (!holds) throw new Error(`The result of the measurement is not valid: ${what}`);
}

function record(value: unknown, what: string): Record<string, unknown> {
  requireThat(typeof value === 'object' && value !== null && !Array.isArray(value), what);
  return value as Record<string, unknown>;
}

function array(value: unknown, what: string): unknown[] {
  requireThat(Array.isArray(value) && value.length > 0 && value.length <= 1000, what);
  return value;
}

function text(value: unknown, pattern: RegExp, what: string): string {
  requireThat(typeof value === 'string' && pattern.test(value), what);
  return value;
}

function positive(value: unknown, what: string): number {
  requireThat(typeof value === 'number' && Number.isFinite(value) && value > 0, what);
  return value;
}

/**
 * Reads a result that was written on a machine on which the measured packages ran. It takes only
 * what it knows, because the result ends up in a page and in issues of this repository.
 */
export function readResult(json: string): Result {
  const { date, about, clients, packages, rounds } = record(JSON.parse(json), 'no object');
  const read = array(clients, 'clients').map((value): Measured => {
    const { name, version, commit } = record(value, 'a client');
    return {
      name: text(name, /^[a-z0-9.-]+( \(copy\))?$/, 'the name of a client'),
      version: text(version, VERSION, 'a version'),
      ...(commit !== undefined && {
        commit: text(commit, /^([0-9a-f]{40}|unknown)$/, 'a commit'),
      }),
    };
  });
  const names = read.map(({ name }) => name);
  const [pg, prisma7, reference, copy] = names;
  requireThat(
    pg === 'pg' && prisma7 === 'prisma7' && copy === `${reference} (copy)` && names.length > 4,
    'the clients are not pg, Prisma 7, the reference twice, and another build',
  );
  return {
    date: text(date, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/, 'the date'),
    about: Object.fromEntries(
      Object.entries(record(about, 'the description')).map(([name, value]) => [
        text(name, /^[\w .-]{1,80}$/, 'the description'),
        text(value, /^[\w .,;:()@/+~`-]{1,5000}$/, `the description of ${name}`),
      ]),
    ),
    clients: read,
    packages: Object.fromEntries(
      Object.entries(record(packages, 'the packages')).map(([build, list]) => {
        requireThat(names.includes(build), 'the build of the packages');
        const valid = array(list, 'the packages').map((each) =>
          text(each, /^@?[\w./-]+@[\w.+-]+$/, 'a package'),
        );
        return [build, valid];
      }),
    ),
    rounds: array(rounds, 'the rounds').map((value) => {
      const round = record(value, 'a round');
      return Object.fromEntries(
        ALL_REQUESTS.map((request) => {
          const samples = record(round[request], `the request ${request}`);
          return [
            request,
            Object.fromEntries(
              names.map((name) => {
                return [name, positive(samples[name], `${request} of ${name}`)];
              }),
            ),
          ];
        }),
      );
    }),
  };
}

/** The reference is the first build, which is measured twice, and the build to judge is the last. */
export function namesIn({ clients }: Result) {
  const [, , reference, copy] = clients;
  const candidate = clients.at(-1);
  if (!(reference && copy && candidate)) throw new Error('The result has too few clients');
  return { reference: reference.name, copy: copy.name, candidate: candidate.name };
}

export function buildIn({ clients }: Result, name: string): { version: string; commit: string } {
  const client = clients.find((each) => each.name === name);
  if (client === undefined) throw new Error(`The result has no ${name}`);
  return { version: client.version, commit: client.commit ?? 'unknown' };
}

/** What the reference and its copy differ by is noise. */
export function costOfCopy(result: Result): Cost {
  const { reference, copy } = namesIn(result);
  return costOf(result.rounds, copy, [reference]);
}

export function costOfCandidate(result: Result): Cost {
  const { reference, copy, candidate } = namesIn(result);
  return costOf(result.rounds, candidate, [reference, copy]);
}
