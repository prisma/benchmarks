import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { KindName } from '../../shop/caller.ts';
import type { Counts } from './counts.ts';
import type { Pause } from './pauses.ts';
import type { RecordCounts } from './records.ts';
import type { Load } from './traffic.ts';

declare const foreign: unique symbol;
/**
 * A text that we didn't write, such as the error of a tool, or its SQL. It can say anything, so no public page may show
 * it. TypeScript takes it for a symbol, because it refuses one in a template string, too. Really, it is an object that
 * throws wherever it would become a part of a text, as in `join()`. In a results file, it is an ordinary text.
 */
export type ForeignText = symbol & { readonly [foreign]: true };

class TextByOthers {
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
  toString(): never {
    throw new Error('A text that we did not write must not become a part of ours.');
  }
  toJSON() {
    return this.text;
  }
}
export const foreignText = (text: string) => new TextByOthers(text) as unknown as ForeignText;
/** Only for the terminal of whoever measures. */
export const plainTextOf = (text: ForeignText) => (text as unknown as TextByOthers).text;

/** The details of each step that a server lost because we stopped it. nights/page.ts finds it by this text. */
export const STOPPED_WHILE_BUSY =
  'The server was still busy with old requests long after they had been sent, so it was stopped.';

// The lists of names that a results file may hold. nights/reader.ts refuses all others.
export const TOOLS = ['pg', 'Prisma 7', 'Prisma 8'] as const;
/** Each is a kind of call by itself, without a web server (see shop/caller.ts). */
export const SINGLE_CALLS = [
  ...(['read 1 customer', 'read 50 customers', 'read 5,000 customers'] as const),
  'read 50 customers with their latest 3 orders',
  ...(['create 1 product', 'update 1 product', 'upsert 1 product', 'delete 1 product'] as const),
  ...(['create 100 products', 'add up the orders of 50 customers'] as const),
  ...(['read the latest order of each of 50 customers', 'take the next open order'] as const),
] as const satisfies readonly KindName[];
export const TASKS = [
  ...(['whole traffic', 'product page', 'category', 'add to cart', 'my orders'] as const),
  ...(['checkout', 'customers with their latest orders'] as const),
  ...(['customers with what they spent', 'next order to pack', 'all orders'] as const),
  'order by tracking number',
  // Only for the patterns that make an app slow (see cases.ts).
  ...(['check out with a payment', 'add new products', 'load a price list'] as const),
  ...(['import a customer', 'sales by day'] as const),
  ...SINGLE_CALLS,
  /** Many order items, as a file. Only for the memory that it takes. */
  'export',
  /** From starting the runtime to the first answer that needed the database. */
  'cold start',
] as const;
export type Task = (typeof TASKS)[number];
export const TASK_SIZES = [
  ...(['not yet in it', 'already in it'] as const),
  ...(['1 item', '2 items', '3 items', '4 items', '5 items'] as const),
  ...(['10 customers', '50 customers', '50 customers with 1,000 orders each'] as const),
  ...([
    '500 products',
    '2,000 products',
    'page 2',
    'page 1,000',
    '10 orders',
    '50 orders',
  ] as const),
  ...(['50,000 orders', '550,000 orders'] as const),
  ...(['10 products', '100 products', '2 orders', '20 orders', '7 days', '30 days'] as const),
  ...(['10 checkouts per second', '50 checkouts per second'] as const),
] as const;
/** The indexes of shop/schema.sql, or what a case of a slow query changes about them (see cases.ts). */
export const INDEXES = [
  ...(['those of the shop', 'without the one on the customer'] as const),
  ...(['also one on customer and order id', 'without the one on the tracking number'] as const),
] as const;
const WAYS_OF_SERVERS = ['named statements', 'relationJoins', 'prepared queries'] as const;
export const EXPORT_WAYS = ['all at once', 'in a loop', 'with cursor', 'page by page'] as const;
/** Ways to do a single request. The server of the main way has them beside the usual one. */
const WAYS_OF_ONE_REQUEST = [
  ...(['links counted', 'fewer calls', 'one statement', 'same steps as Prisma'] as const),
  ...(['queries in a loop', 'no limit', 'offset', 'concurrent lookups'] as const),
  ...(['creates in a loop', 'adding up in the app', 'payment in the transaction'] as const),
  ...(['ids first', 'orders in raw SQL', 'one SQL statement', 'three creates'] as const),
  /** A main way of `pg`, where an index is missing. */
  'orders in a second statement',
  ...EXPORT_WAYS,
] as const;

export const WAYS = [...WAYS_OF_SERVERS, ...WAYS_OF_ONE_REQUEST] as const;
export const ROLES = ['main', 'faster option', 'slow way', 'one of several'] as const;

/** One way to use a tool, for all tasks or for a single one. */
export interface Way {
  /**
   * `main` is how users of the tool do it, as its documentation teaches. `faster option` takes an extra step.
   * `slow way` is code that makes an app slow. `one of several` is a way of a task that has no main way, which is the
   * export.
   */
  readonly role: (typeof ROLES)[number];
  /** What is different from the main way. */
  readonly option?: (typeof WAYS)[number];
  /** The file in this repository. */
  readonly code: string;
  /** In the whole traffic: the requests that are sent as in the main way, because the option would slow them down. */
  readonly mainWayFor?: readonly Task[];
}

export const isWayOfOneRequest = ({ option }: Way): boolean =>
  WAYS_OF_ONE_REQUEST.some((each) => each === option);

/** The version of the file's format. Raise it when `readRun` can no longer read older files. */
export const FORMAT = 2;

/** How long the warm-up of a full run takes. A shorter one shows that a run was made with `--short`. */
export const FULL_WARM_UP_SECONDS = 240;

/** The cores that PostgreSQL has to itself. */
export const DATABASE_CORES = 2;

/** One run, as it is stored in a file: what holds for all of it, and what was measured. */
export interface Run {
  readonly format: typeof FORMAT;
  readonly id: string;
  readonly start: string;
  /** Of this repository. */
  readonly benchmarkCommit: string;
  readonly machine: {
    readonly processor: ForeignText;
    readonly cores: number;
    readonly memoryGb: number;
    readonly system: ForeignText;
  };
  readonly databaseSettings: Readonly<Record<string, string>>;
  /**
   * What PostgreSQL ran in, such as `podman 4.9.3`, and its network, such as `none`. Some networks slow the connections
   * down, so runs with different ones don't belong into one median.
   */
  readonly databaseContainer: { readonly engine: string; readonly network: string };
  /** The median of 200 small commits before anything was measured. It shows that `minWalWriteMs` was true. */
  readonly measuredCommitMs?: number;
  /** The names of tools and runtimes, in the random order in which they were measured. */
  readonly clientOrder: string[];
  /** All packages of each tool, by its name and version. */
  readonly packages: Record<string, string[]>;
  /** Each SQL text that the tools sent while their queries were counted, by the id that the figures name. */
  readonly sqlTexts?: Readonly<Record<string, ForeignText>>;
  /**
   * By the name of the server, as in `clientOrder`. A server that ended early has used up less than usual. Older files
   * don't say it, nor does any for a server that didn't start. The counting of queries and the slow queries have copies
   * of the shops of their own, and don't count here.
   */
  readonly suppliesUsed?: SuppliesUsed;
  /** Until the last measurement is stored. A run that was stopped keeps it. Older files don't say it. */
  readonly isUnfinished?: boolean;
  readonly measurements: Measurement[];
}

/** The name of an SQL text in `sqlTexts`. */
export const sqlIdOf = (sql: string): string =>
  createHash('sha256').update(sql).digest('hex').slice(0, 12);

export type SuppliesUsed = Readonly<Record<string, Partial<Record<'young' | 'grown', Supplies>>>>;

/** Two builds may have the same version, or none that is known, so the name says which build it was. */
export const toolNameOf = ({ name, version, build }: Measurement['tool']): string =>
  `${name} ${version}${build !== undefined && build !== version ? ` (${build})` : ''}`;

/** The server that answers in this way. No other server of a run has this name. */
export const clientNameOf = (tool: Measurement['tool'], way: Way, runtime: string): string =>
  `${toolNameOf(tool)}${way.option && !isWayOfOneRequest(way) ? ` with ${way.option}` : ''} on ${runtime}`;

export const STEPS = [
  ...(['warm-up', 'alone, little traffic', 'alone, maximum'] as const),
  ...(['whole traffic', 'whole traffic, maximum'] as const),
  /** One way of a slow query, or the better way beside it, alone and with little traffic. */
  'slow queries',
  /** Checkouts with a payment in one of the two ways, and the product pages that other customers ask for meanwhile. */
  'payments beside product pages',
  /** One kind of call, one at a time or ten always under way, in a process without a web server. */
  'single calls',
  /** One request at a time, without timing. */
  'counting queries',
  /** The whole traffic for all tools at the same time, or an export by itself. Nothing is timed. */
  'memory',
  /** A new server each time, from a bundle. */
  'cold start',
] as const;
export type Step = (typeof STEPS)[number];

/** One task, done by one version of a tool, under one set of conditions, in one step of the run. */
export interface Measurement {
  /** A request, or the whole traffic, which has the share of each request. */
  readonly task: {
    readonly name: Task;
    readonly version: number;
    readonly shares?: Partial<Record<Task, number>>;
  };
  readonly way: Way;
  readonly tool: {
    readonly name: (typeof TOOLS)[number];
    readonly version: string;
    readonly build?: string;
    readonly commit?: string;
  };
  readonly conditions: {
    readonly runtime: string;
    readonly database: string;
    /** The data: orders for each customer and reviews for each product are averages. */
    readonly shop: {
      readonly name: 'young' | 'grown';
      readonly customers: number;
      readonly ordersPerCustomer: number;
      readonly products: number;
      readonly reviewsPerProduct: number;
      /** Further customers with 1,000 orders each, and products in one further category. The traffic asks for neither. */
      readonly customersWithLongHistory: number;
      readonly productsInLargeCategory: number;
      /** Orders that waited to be packed when the run began. Older files don't say it. */
      readonly openOrders?: number;
    };
    readonly indexes: (typeof INDEXES)[number];
    /** The delay of the network. While queries are counted, how long our query log holds each answer back instead. */
    readonly roundTripMs: number;
    readonly connections: number;
    /** Not limited while queries are counted. */
    readonly serverCores?: number;
    readonly serverMemoryGb?: number;
    /**
     * How long each write of PostgreSQL's write-ahead log takes at least. Older files don't say it: they had no delay.
     * Nor does the counting of queries, where nothing is timed.
     */
    readonly minWalWriteMs?: number;
    /**
     * The kind of this request, such as `3 items`, if the number of queries depends on it, and how many percent
     * of these requests are of this kind in the other steps. A case of a slow query always has a size, and no share.
     */
    readonly taskSize?: { readonly name: (typeof TASK_SIZES)[number]; readonly share?: number };
    /** A request that takes longer has failed. */
    readonly requestTimeoutSeconds: number;
  };
  readonly step: Step;
  /** What was sent. With `shareOfMaximum`, the rate follows from the tool's own maximum, if that is known. */
  readonly load: Load | { readonly shareOfMaximum: number; readonly perSecond?: number };
  readonly seconds: number;
  /** When the step began, if anything was sent. */
  readonly start?: string;
  /** Either these, or the reason why there are none. */
  readonly figures?: Figures;
  readonly missing?: Missing;
}

/** Of a slow query, in any step. */
export const isSlowCase = ({ step, conditions: { taskSize } }: Measurement): boolean =>
  step === 'slow queries' ||
  step === 'payments beside product pages' ||
  (taskSize !== undefined && taskSize.share === undefined);

export const isSingleCall = ({ task }: Measurement): boolean =>
  SINGLE_CALLS.some((name) => name === task.name);

/** In servers of their own, after all others. */
export const hasOwnServers = ({ step }: Pick<Measurement, 'step'>): boolean =>
  step === 'memory' || step === 'cold start';

export const REASONS = [
  ...(['above 80% of the maximum', 'wrong answers'] as const),
  /** A result of the tool in this step. */
  'the tool failed',
  /** So is this: the server needed more memory than it has, and ended. */
  'ran out of memory',
  /**
   * And this: of the servers that ran at the same time, it had grown most when they had nearly used up what they have
   * together. It was ended so that the others could go on. By itself, this doesn't say that it leaks.
   */
  'stopped to leave memory for the others',
  /** This says nothing about the tool. */
  'the test failed',
  /** Neither does this: nothing was sent, because of what happened in an earlier step. */
  'not measured',
  /** What no run measures. */
  'left out on purpose',
  /** The build could not be installed. The cause may be the tool, the registry or us. */
  'not installed',
] as const;

export interface Missing {
  readonly reason: (typeof REASONS)[number];
  readonly details: ForeignText;
  readonly failedRequests?: FailedRequests;
  readonly observed?: Observed;
}

/**
 * What was seen in a step in which over 1% of the requests failed. It helps to find the cause, and is never a result of
 * the tool: only the answers that came have a time, so a tool would look faster the more of its requests fail. The busy
 * and stolen cores are averages over the whole step here, and in `Figures` from the first request to the last answer.
 * Without `machine`, its state could not be read. Older files don't have any of this.
 */
export type Observed = Pick<
  Figures,
  | 'responseTimes'
  | 'sendDelays'
  | 'pauses'
  | 'machine'
  | 'memoryOverTime'
  | 'memoryInUse'
  | 'sharedCoreBusy'
>;

/** What a server used up in its copy of one shop, and how many there were. When none is left, the test itself fails. */
export interface Supplies {
  readonly carts: Supply;
  readonly openOrders: Supply;
}
interface Supply {
  /** With those for requests that the load generator had read ahead and never sent. */
  readonly used: number;
  readonly of: number;
}

/**
 * A measurement whose answers turned out to be wrong, or didn't come, when the server was checked. If its step had failed
 * before, what was seen there stays, and only wrong answers change the reason, so that they don't go unmentioned.
 */
export function withoutFigures(measurement: Measurement, because: Missing): Measurement {
  const { figures: _, missing, ...about } = measurement;
  if (missing?.failedRequests === undefined) return { ...about, missing: because };
  if (because.reason !== 'wrong answers') return measurement;
  return { ...about, missing: { ...missing, ...because } };
}

export interface FailedRequests {
  readonly failed: number;
  /** All that were sent, those that failed included. */
  readonly sent: number;
  /** The error of the first request that failed in this step, whatever kind of request it was. */
  readonly firstFailure: ForeignText;
}

/** What a server sent to PostgreSQL for one request, `BEGIN`, `COMMIT` and the login check included. */
export interface Queries {
  /** The request that was counted, such as `GET /categories/1?page=3`, or the call, such as `customers(77, 50)`. */
  readonly request: string;
  /** In the order in which they were sent. */
  readonly statements: {
    /** Its text in `sqlTexts`. */
    readonly id: string;
    /** Not for comparing tools, because some ways pack related records as JSON into the row of another one. */
    readonly rowsReturned: number;
    /**
     * Of these rows, as PostgreSQL sent them: the values, and a few bytes for each row and each value. For the same
     * records they can differ by about a quarter. A larger difference can show columns that nobody uses.
     */
    readonly bytesReturned: number;
    /**
     * The records in these rows, by model, also those within JSON. A record counts each time that it was sent, no
     * matter with how many of its columns. The login check loads a `Session`, which is no part of a task.
     */
    readonly records?: RecordCounts;
    /**
     * The rows that the scans of its plan read, those that a filter removed included. It follows from the plan
     * that PostgreSQL chose for these data. Statements without a plan, such as `COMMIT`, have none.
     */
    readonly rowsLookedAt?: number;
  }[];
  /** How many of them stand in the longest chain in which each waits for the answer to the one before. */
  readonly longestChain: number;
  /** The records in the answer of the server. If a tool loads more, it needs the others to do the task, or nobody uses them. */
  readonly recordsInAnswer?: RecordCounts;
  /** Why the records are missing, if they could not be counted. Older files don't say it. */
  readonly recordsNotCounted?: { readonly details: ForeignText };
}

/** `second` is counted from the start of the step. */
export interface MemoryAt {
  readonly second: number;
  readonly mb: number;
}

/** Each step has only the figures that it can measure. */
export interface Figures {
  /** Answers per second. At the maximum, this is the throughput. Only the counting of queries has none. */
  readonly perSecond?: number;
  readonly queries?: Queries;
  /** Requests that failed, if any did. They don't count in the other figures. Of a cold start: new servers that failed. */
  readonly failedRequests?: FailedRequests;
  /** The times from when a request was due until its answer was complete. */
  readonly responseTimes?: Counts;
  /** How long after they were due the load generator sent the requests. The response times include it. */
  readonly sendDelays?: Counts;
  readonly pauses?: { readonly delayThresholdMs: number; readonly each: Pause[] };
  /** CPU time of the server for each request, garbage collection included. */
  readonly cpuMsPerRequest?: number;
  /** The same for each interval of the step. `second` is when the interval ended. */
  readonly cpuOverTime?: { readonly second: number; readonly cpuMsPerRequest: number }[];
  /** The time that PostgreSQL reports for planning and running its statements. */
  readonly databaseMsPerRequest?: number;
  /** Of an export, it includes the memory before it. */
  readonly highestMemoryMb?: number;
  /** At the end of the step with little traffic. Before an export: of the new server after one small request. */
  readonly memoryMb?: number;
  /** The memory of the process (its resident set) during the steady traffic. */
  readonly memoryOverTime?: MemoryAt[];
  /** Only on Node: what its heap held right after each full garbage collection. */
  readonly memoryInUse?: MemoryAt[];
  /** When all servers ran at the same time: how busy the core was that they share, on average. At 1, it was full. */
  readonly sharedCoreBusy?: number;
  /** Of a cold start: the ms until the answer, of each new server that gave one, in the order of their starts. */
  readonly firstAnswersMs?: number[];
  readonly machine?: {
    /** How many cores were busy on average. The load generator counts together with what feeds it. */
    readonly busyCores: {
      readonly server: number;
      readonly database: number;
      readonly loadGenerator: number;
      /**
       * How busy the core of the load generator was with everything that ran on it, the measuring script and
       * the operating system included. Near 1, the core was full, and that may have held the tool back.
       */
      readonly onLoadCore: number;
    };
    /**
     * How many cores on average the host of a virtual machine took away while it had work for them. It may
     * explain a bad night later. Nothing is decided by it.
     */
    readonly stolenCores: number;
    /**
     * What the server said about its connections to the database, each time it was asked. It is asked only
     * at the maximum, because with little traffic the asking would add too much to what is measured.
     */
    readonly connections?: {
      readonly timesAsked: number;
      readonly averageInUse: number;
      readonly timesAllInUse: number;
      /** How often at least one call waited for a connection. */
      readonly timesWaitedFor: number;
    };
    /** The time of the smallest query, before and after the step. */
    readonly measuredRoundTripMs: [before: number, after: number];
  };
}

export function writeRun(file: string, run: Omit<Run, 'format'>): void {
  mkdirSync(dirname(file), { recursive: true });
  const { measurements, ...about } = run;
  const lines = measurements.map((each) => JSON.stringify(each)).join(',\n');
  const head = JSON.stringify({ format: FORMAT, ...about }, null, 2).slice(0, -2);
  writeFileSync(file, `${head},\n  "measurements": [\n${lines}\n]}\n`);
}

const FOREIGN_FIELDS = new Set(['processor', 'system', 'details', 'firstFailure']);
/** For `JSON.parse`: gives the texts by others their type again. */
function withForeignTexts(name: string, value: unknown): unknown {
  if (name === 'sqlTexts') {
    const texts = Object.entries(value as Record<string, string>);
    return Object.fromEntries(texts.map(([id, sql]) => [id, foreignText(sql)]));
  }
  return FOREIGN_FIELDS.has(name) ? foreignText(String(value)) : value;
}

/** Only for the results of this machine. Those of another one go through `readUntrustedRun`. */
export function readRun(file: string): Run {
  const run: Run = JSON.parse(readFileSync(file, 'utf8'), withForeignTexts);
  if (run.format === undefined) throw new Error(`${file} is not a results file of the shop.`);
  if (run.format !== FORMAT) {
    throw new Error(
      `${file} has format ${run.format}, and this version of the benchmark reads format ${FORMAT}. The commit ${run.benchmarkCommit} wrote it and can show it.`,
    );
  }
  requireFiguresOrReason(run, file);
  return run;
}

export function requireFiguresOrReason({ measurements }: Run, file: string): void {
  for (const { figures, missing, step, task } of measurements) {
    if ((figures === undefined) === (missing === undefined)) {
      throw new Error(
        `${file} is not valid: "${task.name}" in the step "${step}" must have either figures or a reason why they are missing.`,
      );
    }
  }
}
