/** The form of an answer, which is also that of its JSON. projects/benchmarks-page/ says what each part is for. */
import type { Measurement, Task, Way } from '../results.ts';
import type { Kind, LimitedBy, NightCounts, Spread, State, Verdict } from '../verdicts.ts';
import type { Cause } from './written.ts';

export interface Tool {
  readonly name: string;
  readonly version: string;
  readonly released: boolean;
  readonly builtOn?: string;
  readonly commit?: string;
  /** If its nights mix several builds. */
  readonly versions?: readonly string[];
}

export interface ShownWay {
  readonly name: string;
  readonly role: Way['role'];
  readonly mainWayFor?: readonly Task[];
}

export interface ResponseTime extends Spread {
  /** Nights with under 200 answers have none, so it may come from fewer. */
  readonly p95?: Spread & { readonly nights?: number };
}

export interface ShownFigure {
  readonly runtime?: string;
  readonly tool: Tool;
  readonly way: ShownWay;
  readonly state: State;
  readonly nights: NightCounts & {
    readonly held?: number;
    /** The newest night that counts here, if the newer ones say nothing about the tool. */
    readonly newest?: string;
  };
  /** With 80% of its maximum, each tool has another load, so this says which. */
  readonly sentPerSecond?: Spread;
  /** For a task within the traffic, at the maximum: how much of the whole traffic the server answered. */
  readonly trafficPerSecond?: Spread;
  readonly requestsPerSecond?: Spread;
  readonly limitedBy?: LimitedBy;
  readonly atLeast?: boolean;
  readonly responseTimeMs?: ResponseTime;
  readonly cpuMs?: Spread;
  readonly pauses?: { readonly perMinute: Spread; readonly medianLengthMs?: Spread };
  /** A night on which the server ended counts here, and one on which only requests failed doesn't. */
  readonly highestMemoryMb?: Spread & { readonly nights?: NightCounts };
  /** If some failed, but too few to count as a failure of the tool. */
  readonly failedRequestsPercent?: { readonly highestNight: number; readonly nights: number };
  readonly averageQueries?: number;
  readonly source?: string;
}

export interface Comparison {
  readonly runtime?: string;
  readonly of: Tool;
  readonly with: Tool;
  readonly ofWay?: string;
  readonly withWay?: string;
  readonly figure: Kind;
  /** Of the nights that are valid for both. */
  readonly medians: { readonly of: number | null; readonly with: number | null };
  /** Those of each tool's own nights, if they are others. */
  readonly ownMedians?: { readonly of: number | null; readonly with: number | null };
  readonly result: Verdict['result'];
  /** How `of` does beside `with`. Only with a clear difference. */
  readonly direction: 'better' | 'worse' | null;
  /** The larger median divided by the smaller one. */
  readonly ratio: number | null;
  /** Of single nights. Below 1 if the two were the other way round. */
  readonly lowestRatio?: number;
  readonly highestRatio?: number;
  readonly nights: { readonly valid: number; readonly needed: number };
  readonly limit?: { readonly percent: number; readonly atLeastMs?: number };
  readonly limitedBy?: { readonly of: LimitedBy; readonly with: LimitedBy };
  /** Which way the ratio of two maxima errs, if the app didn't limit both. */
  readonly errs?: string;
  readonly because?: {
    readonly tool: string;
    readonly way?: string;
    readonly state: State;
    readonly nights: number;
  };
  readonly lastVerdict: {
    readonly result: Verdict['result'];
    readonly direction: 'better' | 'worse' | null;
    readonly ratio: number;
    readonly versions: readonly [string, string];
    readonly night: string;
    readonly address: string;
  } | null;
}

export interface WithoutComparison {
  readonly tool?: Tool;
  readonly figure?: string;
  readonly reason: string;
}

/** All figures of one task, view and runtime. */
export interface Part {
  readonly figures: readonly ShownFigure[];
  readonly comparisons: readonly Comparison[];
  readonly withoutComparison: readonly WithoutComparison[];
}

export interface ShownCode {
  readonly tool: Tool;
  readonly way: ShownWay;
  readonly task?: Task;
  readonly file: string;
  readonly commit: string;
  readonly lines?: readonly [first: number, last: number];
  readonly text?: string;
  /** Why there is no text. */
  readonly missing?: string;
  readonly changedWithinTheseNights?: true;
}

export interface Notice {
  /** `withdrawn` and `corrected` will also say when, why, and where to look instead. */
  readonly kind: 'trial' | 'nights missing' | 'older figures' | 'withdrawn' | 'corrected';
  readonly text: string;
  readonly nights?: readonly string[];
}

export interface Head {
  readonly form: 1;
  readonly address: string;
  readonly newest: string;
  readonly page?: string;
  readonly otherForms: {
    readonly markdown: string;
    readonly json: string;
    readonly picture: string;
  };
  readonly nights: {
    readonly newest: string;
    readonly from: string;
    readonly count: number;
    readonly nextExpected: string;
  };
  readonly notices: readonly Notice[];
}

export interface Foot {
  readonly meaning: {
    readonly carriesOver: readonly string[];
    readonly doesNotCarryOver: readonly string[];
  };
  readonly notMeasured: readonly { readonly what: string; readonly reason: string }[];
  readonly documentation: readonly { readonly text: string; readonly href: string }[];
  readonly howMeasured: string;
  readonly resultsFile: string;
  readonly licence: string;
}

export type ShownConditions = Partial<Omit<Measurement['conditions'], 'taskSize'>> & {
  readonly runtimes?: readonly string[];
  /** Other versions of the runtime or the database in some of the nights. They don't begin a new median. */
  readonly alsoMeasuredWith?: readonly string[];
  readonly load?: Measurement['load'];
  readonly machine: string;
};

export interface ViewAnswer extends Head, Part, Foot {
  readonly kind: 'view';
  readonly view: string;
  readonly task: {
    readonly name: string;
    readonly term: string;
    readonly version: number;
    readonly description: string;
    readonly sharesPercent?: Partial<Record<Task, number>>;
  };
  readonly conditions: ShownConditions;
  /** The maximum of ways that little traffic can't show. */
  readonly maximum?: Part & { readonly address: string };
  /** In the whole traffic with an option: the tasks that it would slow down, alone with it and without it. */
  readonly keptInMainWay?: readonly {
    readonly task: Task;
    readonly address: string;
    readonly comparison: Comparison;
  }[];
  readonly timeParts: readonly {
    readonly tool: Tool;
    readonly way: ShownWay;
    readonly meanResponseTimeMs: number;
    readonly distanceMs: number;
    readonly databaseMs: number;
    readonly appCpuMs: number;
    readonly notExplainedMs: number;
  }[];
  /** Only of a task that writes: sentences on what the wait for PostgreSQL's log does to a maximum, if one is shown, and to the time that is not explained. */
  readonly walNotes?: { readonly maximum?: string; readonly notExplained?: string };
  readonly queries: readonly {
    readonly tool: Tool;
    readonly way: ShownWay;
    readonly average: number;
    readonly bySize: readonly {
      readonly size?: string;
      readonly shareOfRequestsPercent?: number;
      readonly queries: number;
      readonly waitForEachOther: number;
      readonly recordsLoaded?: Readonly<Record<string, number>>;
      readonly recordsInAnswer?: Readonly<Record<string, number>>;
      readonly bytes: number;
      readonly statements: readonly string[];
      readonly source: string;
    }[];
  }[];
  readonly code: readonly ShownCode[];
  readonly sql: {
    readonly shown: boolean;
    readonly texts?: Readonly<Record<string, string>>;
    readonly reason?: string;
    readonly source: string;
  } | null;
  readonly causes: readonly (Cause & {
    readonly confirmed: boolean;
    readonly because?: string;
    /** What the cause was judged by, and the main ways of Prisma don't send any more. */
    readonly notSentAnyMore?: readonly string[];
  })[];
  readonly whatToWrite: {
    readonly way: string;
    readonly text: string;
    readonly only: string;
    readonly page: string;
  } | null;
  readonly calculated: readonly {
    readonly tool: Tool;
    readonly responseTimeMs: number;
    readonly roundTripMs: number;
    readonly from: {
      readonly measuredMs: number;
      readonly queriesThatWaitForEachOther: number;
      readonly moreForEachMs: number;
    };
  }[];
  readonly atOtherConditions: readonly {
    readonly address: string;
    readonly what: string;
    readonly figure: 'medianMs' | 'requestsPerSecond';
    /** Each tool had another load, so these times are not for comparing tools. */
    readonly otherLoads?: true;
    readonly figures: readonly {
      readonly tool: Tool;
      readonly way?: string;
      readonly state: State;
      readonly median?: number;
      readonly atLeast?: true;
      readonly source?: string;
    }[];
  }[];
}

export interface FrontPage extends Head, Foot {
  readonly kind: 'front page';
  readonly conditions: ShownConditions;
  readonly requests: readonly {
    readonly task: Task;
    readonly name: string;
    readonly shareOfTrafficPercent: number;
    readonly address: string;
    readonly load: Measurement['load'];
    readonly roundTripMs: number;
    readonly figures: readonly ShownFigure[];
    readonly comparisons: readonly Comparison[];
  }[];
  readonly maximum: readonly (ShownFigure & { readonly roundTripMs: number })[];
  readonly maximumComparisons: readonly (Comparison & { readonly roundTripMs: number })[];
  readonly keptInMainWay?: ViewAnswer['keptInMainWay'];
}

export interface UnderLoad extends Head, Foot {
  readonly kind: 'under load';
  readonly task: ViewAnswer['task'];
  readonly conditions: ShownConditions;
  readonly loads: readonly (Part & {
    readonly view: string;
    readonly what: string;
    readonly addresses: readonly string[];
    readonly roundTripMs: number;
    readonly load: Measurement['load'];
  })[];
  readonly keptInMainWay?: ViewAnswer['keptInMainWay'];
  readonly code: readonly ShownCode[];
}

export type Answer = ViewAnswer | FrontPage | UnderLoad;
