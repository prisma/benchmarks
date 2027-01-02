import type { Counts } from '../counts.ts';
import type { Pause } from '../pauses.ts';
import { POSTGRES_SETTINGS } from '../postgres-settings.ts';
import { MODEL_NAMES } from '../records.ts';
import {
  type Figures,
  FORMAT,
  type ForeignText,
  foreignText,
  INDEXES,
  type Measurement,
  type MemoryAt,
  type Missing,
  type Observed,
  type Queries,
  REASONS,
  ROLES,
  type Run,
  STEPS,
  type Supplies,
  type SuppliesUsed,
  TASK_SIZES,
  TASKS,
  TOOLS,
  WAYS,
  type Way,
} from '../results.ts';

/** Returns a value of its own, built from what it knows, or throws. `path` says where the value stands in the file. */
type Reader<T> = (value: unknown, path: string) => T;

function refuse(value: unknown, path: string, wanted: string): never {
  const shown = (JSON.stringify(value) ?? 'missing').slice(0, 100);
  throw new Error(`${path} should be ${wanted}, and is ${shown}`);
}

/** All numbers that count something. */
const count: Reader<number> = (value, path) =>
  Number.isSafeInteger(value) && (value as number) >= 0
    ? (value as number)
    : refuse(value, path, 'a whole number');

const number: Reader<number> = (value, path) =>
  Number.isFinite(value) ? (value as number) : refuse(value, path, 'a number');

const oneOf = <const T>(known: readonly T[]): Reader<T> => {
  const all = new Set<unknown>(known);
  return (value, path) => (all.has(value) ? (value as T) : refuse(value, path, 'a known name'));
};

/** For what we can't list. The form has to leave no room for a text with a meaning of its own. */
const form =
  (pattern: RegExp): Reader<string> =>
  (value, path) =>
    typeof value === 'string' && pattern.test(value)
      ? value
      : refuse(value, path, `like ${pattern.source}`);

/** Control characters, but for line breaks and tabs, and the signs that change the direction of a text or can't be seen. */
const INVISIBLE = /(?![\n\t])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
const CUT = ' [cut off here]';
const foreign =
  (longest: number): Reader<ForeignText> =>
  (value, path) =>
    typeof value === 'string'
      ? foreignText(
          (value.length > longest
            ? `${value.slice(0, longest - CUT.length)}${CUT}`
            : value
          ).replace(INVISIBLE, ' '),
        )
      : refuse(value, path, 'a text');

const list =
  <T>(each: Reader<T>): Reader<T[]> =>
  (value, path) =>
    Array.isArray(value)
      ? value.map((one, i) => each(one, `${path}[${i}]`))
      : refuse(value, path, 'a list');

const atLeastOne =
  <T>(each: Reader<T>): Reader<T[]> =>
  (value, path) => {
    const all = list(each)(value, path);
    return all.length > 0 ? all : refuse(value, path, 'a list of at least one');
  };

const pair =
  (each: Reader<number>): Reader<[number, number]> =>
  (value, path) => {
    const [first, second, ...others] = list(each)(value, path);
    return first !== undefined && second !== undefined && others.length === 0
      ? [first, second]
      : refuse(value, path, 'two numbers');
  };

const entriesOf = (value: unknown, path: string): [string, unknown][] =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.entries(value)
    : refuse(value, path, 'an object');

const map =
  <K extends string, T>(name: Reader<K>, each: Reader<T>): Reader<Record<K, T>> =>
  (value, path) =>
    Object.fromEntries(
      entriesOf(value, path).map(([key, one]) => {
        const known = name(key, `The name of a field in ${path}`);
        return [known, each(one, `${path}.${known}`)];
      }),
    ) as Record<K, T>;

interface Optional<T> {
  readonly ifThere: Reader<T>;
}
const optional = <T>(ifThere: Reader<T>): Optional<T> => ({ ifThere });

/** TypeScript asks for a reader of every field here, and for `optional` where a field may be missing. */
type Fields<T> = {
  readonly [K in keyof T]-?: undefined extends T[K]
    ? Optional<Exclude<T[K], undefined>>
    : Reader<T[K]>;
};

const object =
  <T extends object>(fields: Fields<T>): Reader<T> =>
  (value, path) => {
    const given = new Map(entriesOf(value, path));
    const read: [string, unknown][] = [];
    for (const [name, field] of Object.entries<Optional<unknown> | Reader<unknown>>(fields)) {
      const each = typeof field === 'function' ? field : field.ifThere;
      if (given.has(name)) read.push([name, each(given.get(name), `${path}.${name}`)]);
      else if (typeof field === 'function') refuse(undefined, `${path}.${name}`, 'there');
      given.delete(name);
    }
    for (const name of given.keys()) refuse(name, `The name of a field in ${path}`, 'known');
    return Object.fromEntries(read) as T;
  };

const LONGEST_TEXT = 20_000;
/** An unreleased build that a night measures is always one of `dev`. Of a build that isn't installed, the version may be unknown. */
const VERSION = String.raw`(\d{1,4}\.\d{1,4}\.\d{1,4}(-dev\.\d{1,5})?|unknown)`;
const BUILD = ['latest', 'dev'];
const RUNTIME = String.raw`(Node|Bun) \d{1,4}\.\d{1,4}\.\d{1,4}`;
const TOOL = `(${TOOLS.join('|')}) ${VERSION}( \\((${BUILD.join('|')})\\))?`;
const whole = (source: string) => form(new RegExp(`^${source}$`));

const time: Reader<string> = (value, path) =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value)) && isSameTime(value)
    ? value
    : refuse(value, path, 'a time');
const isSameTime = (value: string) => new Date(value).toISOString() === value;

const counts: Reader<Counts> = list(pair(count));
const records = map(oneOf(MODEL_NAMES), count);

const way = object<Way>({
  role: oneOf(ROLES),
  option: optional(oneOf(WAYS)),
  code: whole(String.raw`shop/(pg|prisma7|prisma8)/[a-z-]{1,40}\.ts`),
  mainWayFor: optional(list(oneOf(TASKS))),
});

const failedRequests = object<NonNullable<Missing['failedRequests']>>({
  failed: count,
  sent: count,
  firstFailure: foreign(LONGEST_TEXT),
});

const queries = object<Queries>({
  request: whole(
    String.raw`((GET|POST) /[a-z-]{1,20}(/(TRACK-)?\d{1,12})?(\?[a-z]{1,10}=[\w-]{1,30}(&[a-z]{1,10}=[\w-]{1,30}){0,2})?|[a-zA-Z]{1,30}\(((DELETE-)?\d{1,12}(, \d{1,12})?)?\))`,
  ),
  statements: list(
    object<Queries['statements'][number]>({
      id: whole('[0-9a-f]{12}'),
      rowsReturned: count,
      bytesReturned: count,
      records: optional(records),
      // PostgreSQL gives the average of a repeated scan, which may be no whole number.
      rowsLookedAt: optional(number),
    }),
  ),
  longestChain: count,
  recordsInAnswer: optional(records),
  recordsNotCounted: optional(object({ details: foreign(LONGEST_TEXT) })),
});

type Machine = NonNullable<Figures['machine']>;
const memoryOverTime = list(object<MemoryAt>({ second: number, mb: number }));
/** Also for a step in which too many requests failed. */
const observedFields: Fields<Observed> = {
  responseTimes: optional(counts),
  sendDelays: optional(counts),
  pauses: optional(
    object<NonNullable<Figures['pauses']>>({
      delayThresholdMs: number,
      each: list(object<Pause>({ startMs: number, lengthMs: number, delayedAnswers: count })),
    }),
  ),
  machine: optional(
    object<Machine>({
      busyCores: object<Machine['busyCores']>({
        ...{ server: number, database: number, loadGenerator: number, onLoadCore: number },
      }),
      stolenCores: number,
      connections: optional(
        object<NonNullable<Machine['connections']>>({
          ...{ timesAsked: count, averageInUse: number },
          ...{ timesAllInUse: count, timesWaitedFor: count },
        }),
      ),
      measuredRoundTripMs: pair(number),
    }),
  ),
  memoryOverTime: optional(memoryOverTime),
  memoryInUse: optional(memoryOverTime),
  sharedCoreBusy: optional(number),
};
const figures = object<Figures>({
  perSecond: optional(number),
  queries: optional(queries),
  failedRequests: optional(failedRequests),
  ...observedFields,
  cpuMsPerRequest: optional(number),
  cpuOverTime: optional(
    list(
      object<NonNullable<Figures['cpuOverTime']>[number]>({
        second: number,
        cpuMsPerRequest: number,
      }),
    ),
  ),
  databaseMsPerRequest: optional(number),
  highestMemoryMb: optional(number),
  memoryMb: optional(number),
  firstAnswersMs: optional(list(number)),
});

type Conditions = Measurement['conditions'];
const conditions = object<Conditions>({
  runtime: whole(RUNTIME),
  database: whole(String.raw`PostgreSQL \d{1,3}(\.\d{1,3})?`),
  shop: object<Conditions['shop']>({
    name: oneOf(['young', 'grown']),
    ...{ customers: count, ordersPerCustomer: count, products: count, reviewsPerProduct: count },
    ...{ customersWithLongHistory: count, productsInLargeCategory: count },
    openOrders: optional(count),
  }),
  indexes: oneOf(INDEXES),
  roundTripMs: number,
  connections: count,
  serverCores: optional(count),
  serverMemoryGb: optional(number),
  minWalWriteMs: optional(number),
  taskSize: optional(
    object<NonNullable<Conditions['taskSize']>>({
      name: oneOf(TASK_SIZES),
      share: optional(number),
    }),
  ),
  requestTimeoutSeconds: number,
});

type Load = Measurement['load'];
type LoadWith<K extends PropertyKey> = Extract<Load, Readonly<Record<K, unknown>>>;
/** By the field that only this kind has. A new kind, or a new field of one, doesn't compile without a line. */
const LOADS: {
  [K in Load extends infer L ? (L extends L ? keyof L : never) : never]: Reader<LoadWith<K>>;
} = {
  atOnce: object<LoadWith<'atOnce'>>({ atOnce: count }),
  shareOfMaximum: object<LoadWith<'shareOfMaximum'>>({
    shareOfMaximum: number,
    perSecond: optional(number),
  }),
  perSecond: object<LoadWith<'perSecond'>>({ perSecond: number }),
};
const load: Reader<Load> = (value, path) => {
  const given = new Set(entriesOf(value, path).map(([name]) => name));
  if (given.has('atOnce')) return LOADS.atOnce(value, path);
  return LOADS[given.has('shareOfMaximum') ? 'shareOfMaximum' : 'perSecond'](value, path);
};

const measurement = object<Measurement>({
  task: object<Measurement['task']>({
    name: oneOf(TASKS),
    version: count,
    shares: optional(map(oneOf(TASKS), number)),
  }),
  way,
  tool: object<Measurement['tool']>({
    name: oneOf(TOOLS),
    version: whole(VERSION),
    build: optional(oneOf(BUILD)),
    commit: optional(whole('([0-9a-f]{40}|unknown)')),
  }),
  conditions,
  step: oneOf(STEPS),
  load,
  seconds: number,
  start: optional(time),
  figures: optional(figures),
  missing: optional(
    object<Missing>({
      reason: oneOf(REASONS),
      details: foreign(LONGEST_TEXT),
      failedRequests: optional(failedRequests),
      observed: optional(object<Observed>(observedFields)),
    }),
  ),
});

const clientName = whole(`${TOOL}( with (${WAYS.join('|')}))? on ${RUNTIME}`);
const supply = object<Supplies['carts']>({ used: count, of: count });
const supplies = object<Supplies>({ carts: supply, openOrders: supply });

const run = object<Run>({
  format: oneOf([FORMAT]),
  id: whole(String.raw`\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z`),
  start: time,
  benchmarkCommit: whole('[0-9a-f]{40}(-dirty)?'),
  machine: object<Run['machine']>({
    processor: foreign(100),
    cores: count,
    memoryGb: count,
    system: foreign(100),
  }),
  databaseSettings: map(
    oneOf(Object.keys(POSTGRES_SETTINGS)),
    whole(String.raw`(on|off|pg_stat_statements|\d{1,6}(kB|MB|GB|ms|s|min|h|d)?)`),
  ),
  databaseContainer: object<Run['databaseContainer']>({
    engine: whole(String.raw`(docker|podman) \d{1,4}(\.\d{1,4}){1,3}`),
    network: oneOf(['none', 'pasta', 'slirp4netns', 'bridge', 'default', 'host']),
  }),
  measuredCommitMs: optional(number),
  clientOrder: atLeastOne(clientName),
  packages: map(
    whole(TOOL),
    list(whole(String.raw`(@[a-z0-9._-]{1,80}/)?[A-Za-z0-9._-]{1,80}@\d[\w.+-]{0,80}`)),
  ),
  sqlTexts: optional(map(whole('[0-9a-f]{12}'), foreign(LONGEST_TEXT))),
  suppliesUsed: optional(
    map(
      clientName,
      object<SuppliesUsed[string]>({ young: optional(supplies), grown: optional(supplies) }),
    ),
  ),
  isUnfinished: optional(oneOf([true, false])),
  measurements: atLeastOne(measurement),
});

/**
 * Builds a run from what a foreign file holds, field by field. So every name in it is one of ours, every number is a
 * number, and a text that somebody else may have written has the type `ForeignText`. Throws for anything that it
 * doesn't know.
 */
export const runFrom = (value: unknown): Run => run(value, 'The run');
