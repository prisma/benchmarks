import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Counts } from './counts.ts';
import type { Pause } from './pauses.ts';
import type { Load } from './traffic.ts';

/** Counts up when the form changes so that `readRun` can't read older files any more. */
const FORM = 1;

/** The cores that PostgreSQL has to itself. */
export const DATABASE_CORES = 2;

/** One run, as it is stored in a file: what holds for all of it, and what was measured. */
export interface Run {
  readonly form: typeof FORM;
  readonly id: string;
  readonly start: string;
  /** The commit of this repository. */
  readonly benchmark: string;
  readonly machine: {
    readonly processor: string;
    readonly cores: number;
    readonly memoryGb: number;
    readonly system: string;
  };
  readonly databaseSettings: Readonly<Record<string, string>>;
  /** The names of tools and runtimes, in the random order in which they were measured. */
  readonly order: string[];
  /** All packages of each tool, by its name and version. */
  readonly packages: Record<string, string[]>;
  readonly measurements: Measurement[];
}

export type Step =
  | 'warm-up'
  | 'alone, little traffic'
  | 'alone, maximum'
  | 'whole traffic'
  | 'whole traffic, maximum';

/** One task, done by one version of a tool, under one set of conditions, in one step of the run. */
export interface Measurement {
  /** A request, or the whole traffic, which has the share of each request. */
  readonly task: {
    readonly name: string;
    readonly version: number;
    readonly shares?: Record<string, number>;
  };
  readonly way: { readonly role: 'main'; readonly code: string };
  readonly tool: {
    readonly name: string;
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
      readonly ordersEach: number;
      readonly products: number;
      readonly reviewsEach: number;
    };
    /** Those of shop/schema.sql, or what was added to them or taken away. */
    readonly indexes: 'those of the shop';
    readonly roundTripMs: number;
    readonly connections: number;
    readonly serverCores: number;
    readonly serverMemoryGb: number;
    /** A request that takes longer has failed. */
    readonly requestLimitSeconds: number;
  };
  readonly step: Step;
  /** What was sent. With `shareOfMaximum`, the rate follows from the tool's own maximum, if that is known. */
  readonly load: Load | { readonly shareOfMaximum: number; readonly perSecond?: number };
  readonly seconds: number;
  /** Either these, or the reason why there are none. */
  readonly figures?: Figures;
  readonly missing?: Missing;
}

export interface Missing {
  /**
   * `the tool failed` is a result of the tool in this step. `the test failed` says nothing about the
   * tool, and neither does `not measured`: nothing was sent, because of what happened in an earlier step.
   */
  readonly reason:
    | 'above 80% of the maximum'
    | 'wrong answers'
    | 'the tool failed'
    | 'the test failed'
    | 'not measured';
  readonly details: string;
  readonly failed?: Failed;
}

export interface Failed {
  readonly requests: number;
  /** Of so many that were sent. */
  readonly of: number;
  /** What happened to the first of the step. */
  readonly why: string;
}

/** Each step has only the figures that it can measure. */
export interface Figures {
  /** Answers per second. At the maximum, this is the throughput. */
  readonly perSecond: number;
  /** Requests that failed, if any did. They don't count in the other figures. */
  readonly failed?: Failed;
  /** The times from when a request was due until its answer was complete. */
  readonly responseTimes?: Counts;
  /** How long after they were due the requests were sent. */
  readonly sentLate?: Counts;
  readonly pauses?: { readonly delayedByMs: number; readonly each: Pause[] };
  /** CPU time of the server for each request, garbage collection included. */
  readonly cpuMs?: number;
  /** The same in the course of the step: until each second. */
  readonly cpuCourse?: { readonly second: number; readonly cpuMs: number }[];
  /** The time for each request that PostgreSQL reports for planning and running its statements. */
  readonly databaseMs?: number;
  readonly highestMemoryMb?: number;
  readonly machine?: {
    /** How many cores were busy on average with the server, PostgreSQL, and what sends the requests. */
    readonly serverCores: number;
    readonly databaseCores: number;
    readonly senderCores: number;
    /**
     * How many cores on average the host of a virtual machine took away while it had work for them. It may
     * explain a bad night later. Nothing is decided by it.
     */
    readonly stolenCores: number;
    /**
     * At the maximum: how often the server was asked for the state of its connections, how many were in use
     * on average, how often all were, and how often a call waited for one. With little traffic, asking
     * would add too much to what is measured.
     */
    readonly connections?: {
      readonly inUse: number;
      readonly asked: number;
      readonly allInUse: number;
      readonly waiting: number;
    };
    /** The time of the smallest query, before and after the step. */
    readonly roundTripMs: [before: number, after: number];
  };
}

export function writeRun(file: string, run: Omit<Run, 'form'>): void {
  mkdirSync(dirname(file), { recursive: true });
  const { measurements, ...about } = run;
  const lines = measurements.map((each) => JSON.stringify(each)).join(',\n');
  const head = JSON.stringify({ form: FORM, ...about }, null, 2).slice(0, -2);
  writeFileSync(file, `${head},\n  "measurements": [\n${lines}\n]}\n`);
}

export function readRun(file: string): Run {
  const run: Run = JSON.parse(readFileSync(file, 'utf8'));
  if (run.form !== FORM) {
    throw new Error(`${file} has the form ${run.form}, and this command reads form ${FORM}.`);
  }
  for (const { figures, missing, step, task } of run.measurements) {
    if ((figures === undefined) === (missing === undefined)) {
      throw new Error(`${file}: ${task.name}, ${step}, needs either figures or a reason for none.`);
    }
  }
  return run;
}
