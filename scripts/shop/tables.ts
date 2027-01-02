import { quantile } from '../report.ts';
import { type Counts, meanOf, quantileOf, sizeOf } from './counts.ts';
import { DELAY_THRESHOLD_MS } from './pauses.ts';
import type { RecordCounts } from './records.ts';
import {
  DATABASE_CORES,
  EXPORT_WAYS,
  type Figures,
  hasOwnServers,
  isSingleCall,
  isSlowCase,
  isWayOfOneRequest,
  type Measurement,
  type MemoryAt,
  type Missing,
  plainTextOf,
  type Queries,
  type Run,
  SINGLE_CALLS,
  toolNameOf,
} from './results.ts';
import { ANSWERS_FOR_P95 } from './verdicts.ts';
import {
  isWritingCase,
  isWritingShopRequest,
  noteOnMaximum,
  noteOnNotExplained,
  noteOnWritingCalls,
  noteOnWritingCases,
  WRITING_CALLS,
} from './wal-notes.ts';

const toolOf = ({ tool, conditions }: Measurement) =>
  `${toolNameOf(tool)}, ${conditions.runtime.split(' ')[0]}`;

const isCounting = ({ step }: Measurement) => step === 'counting queries';

const isMain = ({ way }: Measurement) => way.role === 'main';

/** The note on PostgreSQL's log for these measurements, or none if they ran before there was a delay. */
const walNoteOn = (some: readonly Measurement[], textFor: (ms: number) => string): string[] => {
  const ms = some.find(({ conditions }) => conditions.minWalWriteMs !== undefined)?.conditions
    .minWalWriteMs;
  return ms === undefined ? [] : [textFor(ms)];
};

function loadLabel({ load, conditions, step }: Measurement): string {
  if ('shareOfMaximum' in load) return `${load.shareOfMaximum * 100}% of its maximum`;
  if ('perSecond' in load) {
    const shop = conditions.shop.name === 'young' ? ', young shop' : '';
    return `${load.perSecond} per second${shop}`;
  }
  return `${step.startsWith('warm-up') ? 'warm-up' : 'maximum'}, ${conditions.roundTripMs} ms to the database`;
}

const digits = (value: number) => (value < 10 ? value.toFixed(2) : value.toFixed(0));

/** The p95 needs enough answers. */
const medianAndP95Of = (times: Counts) =>
  digits(quantileOf(times, 0.5)) +
  (sizeOf(times) >= ANSWERS_FOR_P95 ? `, ${digits(quantileOf(times, 0.95))}` : '');

/**
 * What limited the throughput. In this order, because with 32 requests under way some nearly always wait
 * for a connection, also when the server or the database is what is slow.
 */
export function bottleneckOf(machine: Figures['machine']): string {
  if (machine === undefined) return 'not known';
  const { busyCores, connections } = machine;
  if (busyCores.server >= 0.95) return 'app';
  if (busyCores.database >= 0.85 * DATABASE_CORES) return 'database';
  if (connections && connections.timesAllInUse >= 0.9 * connections.timesAsked)
    return 'connections';
  return 'not known';
}

/** From when on, the load generator's own delay is a part of the response time that a reader should know. */
const LATE_MS = 5;
const lateNote = ({ sendDelays }: Figures) =>
  sendDelays && quantileOf(sendDelays, 0.95) > LATE_MS ? ' (sent late)' : '';

const failedNote = ({ failedRequests: some }: Figures) =>
  some ? ` (${((100 * some.failed) / some.sent).toFixed(2)}% failed)` : '';

/** What stands in a table where the figure would be. */
const NO_FIGURES: Record<Missing['reason'], string> = {
  'above 80% of the maximum': 'not measured: above 80% of its maximum',
  'wrong answers': 'wrong answers',
  'the tool failed': 'the tool failed',
  'ran out of memory': 'ran out of memory',
  'stopped to leave memory for the others': 'stopped to leave memory for the others',
  'the test failed': 'the benchmark itself failed',
  'not measured': 'not measured',
  'left out on purpose': 'left out on purpose',
  'not installed': 'not installed',
};

/** In Markdown. The first cell of each row names it. */
export function markdownTable(title: string, columns: string[], rows: string[][]): string {
  const lines = [['', ...columns], ['---', ...columns.map(() => '---:')], ...rows];
  return `${title}\n\n${lines.map((line) => `| ${line.join(' | ')} |`).join('\n')}`;
}

const rowLabel = (each: Measurement) =>
  `${each.task.name}, ${each.step.startsWith('alone') ? 'alone, ' : ''}${loadLabel(each)}`;

/** What stands in a cell, with its notes, or why there is no figure. */
function cellOf(
  measurement: Measurement | undefined,
  show: (figures: Figures, seconds: number) => string | undefined,
  showMissing?: (missing: Missing) => string | undefined,
): string {
  if (measurement?.missing) {
    return showMissing?.(measurement.missing) ?? NO_FIGURES[measurement.missing.reason];
  }
  if (measurement?.figures === undefined) return '';
  const { figures, seconds } = measurement;
  return `${show(figures, seconds) ?? ''}${failedNote(figures)}${lateNote(figures)}`;
}

/** The measurement of a row that belongs into a column. */
function theOnly(
  row: readonly Measurement[],
  columnOf: (each: Measurement) => string,
  column: string,
): Measurement | undefined {
  const [found, another] = row.filter((each) => columnOf(each) === column);
  if (found && another) {
    throw new Error(
      `"${rowLabel(found)}" was measured twice with ${column}, for example in two shops, and this table can't show the difference.`,
    );
  }
  return found;
}

/** A row for each task and load, and a column for the main way of each tool on each runtime. */
function table(
  title: string,
  run: Run,
  isIn: (each: Measurement) => boolean,
  show: (figures: Figures, seconds: number) => string | undefined,
): string {
  const some = run.measurements.filter(
    (each) =>
      isMain(each) &&
      isIn(each) &&
      (each.figures === undefined || show(each.figures, 1) !== undefined),
  );
  const tools = [...new Set(run.measurements.map(toolOf))].sort();
  const rows = Map.groupBy(some, rowLabel);
  const cells = [...rows].map(([name, each]) => [
    name,
    ...tools.map((tool) => cellOf(theOnly(each, toolOf, tool), show)),
  ]);
  return markdownTable(title, tools, cells);
}

/**
 * Each cell shows the main way of a tool → another way. An option of a whole server has a column of its own, and a way
 * of one request has a row.
 */
function optionTable(
  title: string,
  run: Run,
  isIn: (each: Measurement) => boolean,
  show: (figures: Figures) => string | undefined,
  ofOneRequest: boolean,
): string {
  const some = run.measurements.filter(isIn);
  const columnOf = (each: Measurement) =>
    ofOneRequest ? toolOf(each) : `${toolOf(each)}, ${each.way.option}`;
  const others = some.filter(
    (each) => !isMain(each) && isWayOfOneRequest(each.way) === ofOneRequest,
  );
  const columns = [...new Set(others.map(columnOf))].sort();
  const labelOf = (each: Measurement) =>
    ofOneRequest ? `${each.way.option}: ${rowLabel(each)}` : rowLabel(each);
  const rows = [...Map.groupBy(others, labelOf)].map(([name, each]) => {
    const mains = some.filter(
      (one) => isMain(one) && each[0] && rowLabel(one) === rowLabel(each[0]),
    );
    return [
      name,
      ...columns.map((column) => {
        const option = theOnly(each, columnOf, column);
        if (option === undefined) return '';
        const main = theOnly(mains, toolOf, toolOf(option));
        return `${cellOf(main, show)} → ${cellOf(option, show)}`;
      }),
    ];
  });
  return markdownTable(title, columns, rows);
}

/** Which requests go without the option in the whole traffic. */
const mainWayNotesOf = ({ measurements }: Run): string[] => [
  ...new Set(
    measurements.flatMap(({ way, tool }) =>
      (way.mainWayFor ?? []).map(
        (name) =>
          `In the whole traffic, ${toolNameOf(tool)} with ${way.option} sends "${name}" as without the option, because the option makes it slower. Alone, it is measured with the option.`,
      ),
    ),
  ),
];

/**
 * A row for each name in the columns. Node and Bun share a column if a tool has the same cells on both. `name` ends
 * with the runtime, after a comma.
 */
export function clientTable(
  title: string,
  columns: readonly { readonly name: string; readonly cells: Readonly<Record<string, string>> }[],
): string {
  const toolIn = (name: string) => name.replace(/, (Node|Bun)$/, '');
  const shown = [
    ...Map.groupBy(columns, ({ name, cells }) => JSON.stringify([toolIn(name), cells])).values(),
  ].flatMap(([first, ...same]) =>
    first ? [{ ...first, name: same.length > 0 ? toolIn(first.name) : first.name }] : [],
  );
  const rows = [...new Set(columns.flatMap(({ cells }) => Object.keys(cells)))];
  return markdownTable(
    title,
    shown.map(({ name }) => name),
    rows.map((row) => [row, ...shown.map(({ cells }) => cells[row] ?? '')]),
  );
}

export const numberAndChain = (queries: number, longestChain: number) =>
  `${queries}, ${longestChain}`;

/** An option is that of a whole server or that of a single request. */
const serverOptionOf = ({ way }: Measurement) => (isWayOfOneRequest(way) ? undefined : way.option);
const requestOptionOf = ({ way }: Measurement) => (isWayOfOneRequest(way) ? way.option : undefined);

const serverNameOf = (each: Measurement) =>
  [toolNameOf(each.tool), serverOptionOf(each), each.conditions.runtime.split(' ')[0]]
    .filter(Boolean)
    .join(', ');

/** The task, its way and its size, and what is special about the conditions. */
const caseLabelOf = (each: Measurement) => {
  const { task, conditions } = each;
  const { taskSize, indexes, shop } = conditions;
  return [
    ...[task.name, requestOptionOf(each), taskSize?.name],
    indexes !== 'those of the shop' && `indexes: ${indexes}`,
    shop.name === 'young' && 'young shop',
  ]
    .filter(Boolean)
    .join(', ');
};

/** The counted queries of the same request: the same server, task, way and shop, in each size of the task. */
export const countedFor = (
  measurement: Measurement,
  measurements: readonly Measurement[],
): Measurement[] =>
  measurements.filter(
    (one) =>
      isCounting(one) &&
      !isSlowCase(one) &&
      serverNameOf(one) === serverNameOf(measurement) &&
      one.task.name === measurement.task.name &&
      requestOptionOf(one) === requestOptionOf(measurement) &&
      one.conditions.shop.name === measurement.conditions.shop.name,
  );

const sum = (numbers: readonly number[]) => numbers.reduce((all, each) => all + each, 0);

/** The mean response time of a request alone, and its parts. Means, because only these add up. */
export function partsOf(
  { figures }: Measurement,
  counted: readonly Measurement[],
): { all: number; distance: number; database: number; app: number; rest: number } | undefined {
  const { responseTimes, databaseMsPerRequest: database, cpuMsPerRequest: app } = figures ?? {};
  const roundTrips = figures?.machine?.measuredRoundTripMs;
  if (!responseTimes?.length || database === undefined || app === undefined || !roundTrips) {
    return undefined;
  }
  const chains = counted.map(
    (each) =>
      ((each.figures?.queries?.longestChain ?? Number.NaN) *
        (each.conditions.taskSize?.share ?? 100)) /
      100,
  );
  // The round trip as it was measured before and after the step, because it is longer than the delay that we add.
  const distance = (sum(chains) * sum(roundTrips)) / roundTrips.length;
  if (chains.length === 0 || Number.isNaN(distance)) return undefined;
  const all = meanOf(responseTimes);
  return { all, distance, database, app, rest: all - distance - database - app };
}

const shownRecords = (records: RecordCounts) =>
  Object.entries(records)
    .map(([model, count]) => `${count} ${model}`)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .join(', ') || 'none';

/** What a request loads for its task, by model, and not for the login check. */
export function loadedRecordsOf(statements: Queries['statements']): Record<string, number> {
  const all: Record<string, number> = {};
  for (const { records = {} } of statements) {
    for (const [model, count] of Object.entries(records)) all[model] = (all[model] ?? 0) + count;
  }
  const { Session: _, ...loaded } = all;
  return loaded;
}

export function shownLoadedRecords({
  statements,
  recordsInAnswer,
  recordsNotCounted,
}: Queries): string {
  if (recordsNotCounted) return 'not counted';
  const shown = shownRecords(loadedRecordsOf(statements));
  return shown === shownRecords(recordsInAnswer ?? {}) ? 'the same' : shown;
}

/** A column for each server, and a row for each label. */
const tableOf = (
  title: string,
  some: readonly Measurement[],
  labelOf: (each: Measurement) => string,
  show: (figures: Figures, each: Measurement) => string | undefined,
  firstColumns: Parameters<typeof clientTable>[1] = [],
  showMissing?: (missing: Missing) => string | undefined,
) =>
  clientTable(title, [
    ...firstColumns,
    ...[...Map.groupBy(some, serverNameOf)]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, all]) => ({
        name,
        cells: Object.fromEntries(
          all.map((each) => [
            labelOf(each),
            cellOf(each, (figures) => show(figures, each), showMissing),
          ]),
        ),
      })),
  ]);

const numbersOf = ({ queries }: Figures) =>
  queries && numberAndChain(queries.statements.length, queries.longestChain);
const rowsOf = ({ queries }: Figures) =>
  queries &&
  `${sum(queries.statements.map(({ rowsLookedAt = 0 }) => rowsLookedAt))} → ${sum(queries.statements.map(({ rowsReturned }) => rowsReturned))}, ${sum(queries.statements.map(({ bytesReturned }) => bytesReturned))} bytes`;

const recordsTablesOf = (title: string, counted: readonly Measurement[]): string[] => {
  const some = counted.filter(
    ({ figures }) => figures?.queries?.recordsInAnswer ?? figures?.queries?.recordsNotCounted,
  );
  if (some.length === 0) return [];
  const inAnswer = Object.fromEntries(
    some.flatMap((each) => {
      const records = each.figures?.queries?.recordsInAnswer;
      return records ? [[caseLabelOf(each), shownRecords(records)]] : [];
    }),
  );
  return [
    tableOf(title, some, caseLabelOf, ({ queries }) => queries && shownLoadedRecords(queries), [
      { name: 'In the answer', cells: inAnswer },
    ]),
  ];
};

/** The patterns that make an app slow, each way in each size. */
function slowQueryTablesOf({ measurements }: Run): string[] {
  // They are measured in a random order, so this puts the ways of the same size together.
  const placeOf = (each: Measurement) => {
    const { conditions, load } = each;
    const rate = 'perSecond' in load ? load.perSecond : 0;
    return [
      ...[each.task.name, conditions.taskSize?.name, conditions.roundTripMs, rate],
      ...[conditions.indexes === 'those of the shop' ? 0 : 1, conditions.indexes],
      each.way.role === 'main' ? 0 : 1,
    ].join();
  };
  const all = measurements
    // All requests of the payments together say nothing that their two kinds don't.
    .filter((each) => isSlowCase(each) && each.task.shares === undefined)
    .sort((a, b) => placeOf(a).localeCompare(placeOf(b), 'en', { numeric: true }));
  const timed = all.filter((each) => !isCounting(each));
  const counted = all.filter(isCounting);
  const besidePages = timed.filter(({ step }) => step !== 'slow queries');
  const labelOf = (each: Measurement) =>
    `${caseLabelOf(each)}, ${'perSecond' in each.load ? each.load.perSecond : '?'} per second, ${each.conditions.roundTripMs} ms to the database`;
  return [
    ...(timed.length === besidePages.length
      ? []
      : [
          tableOf(
            'Slow queries, each way alone: median response time, CPU time of the server and time in the database, in ms',
            timed.filter(({ step }) => step === 'slow queries'),
            labelOf,
            ({ responseTimes, cpuMsPerRequest: cpu, databaseMsPerRequest: database }) =>
              responseTimes?.length && cpu !== undefined && database !== undefined
                ? [quantileOf(responseTimes, 0.5), cpu, database].map(digits).join(', ')
                : undefined,
          ),
          ...walNoteOn(
            timed.filter(({ step, task }) => step === 'slow queries' && isWritingCase(task.name)),
            noteOnWritingCases,
          ),
        ]),
    ...(besidePages.length === 0
      ? []
      : [
          tableOf(
            'Payments beside 10 product pages per second: median response time and p95 of each of the two, in ms. Here, the requests that fail are a result, too',
            besidePages,
            (each) =>
              [each.task.name, requestOptionOf(each), each.conditions.taskSize?.name]
                .filter(Boolean)
                .join(', '),
            ({ responseTimes }) =>
              responseTimes?.length ? medianAndP95Of(responseTimes) : undefined,
          ),
        ]),
    ...(counted.length === 0
      ? []
      : [
          tableOf(
            'Slow queries: the number of queries, and how many stand in the longest chain',
            ...([counted, caseLabelOf, numbersOf] as const),
          ),
          tableOf(
            'Slow queries: rows that the database looked at → rows that it returned, and their bytes',
            ...([counted, caseLabelOf, rowsOf] as const),
          ),
          ...recordsTablesOf(
            'Slow queries: records in the answer of the server, and those that each tool loads for it',
            counted,
          ),
        ]),
  ];
}

const WAYS_OF_SINGLE_CALLS = [
  [1, 'one at a time'],
  [
    10,
    'ten always under way, as on a busy server. There, a call mostly waits for the others, and Prisma 7 joins findUnique calls that start together into one query',
  ],
] as const;

/** The calls without a web server, in the order of their list. */
function singleCallTablesOf({ measurements }: Run): string[] {
  const all = SINGLE_CALLS.flatMap((name) => measurements.filter(({ task }) => task.name === name));
  const timed = all.filter((each) => !isCounting(each));
  const counted = all.filter(isCounting);
  const show = (
    some: readonly Measurement[],
    title: string,
    figuresOf: (figures: Figures) => string | undefined,
  ) => (some.length === 0 ? [] : [tableOf(title, some, caseLabelOf, figuresOf)]);
  return [
    ...WAYS_OF_SINGLE_CALLS.flatMap(([atOnce, how]) =>
      show(
        timed.filter(({ load }) => 'atOnce' in load && load.atOnce === atOnce),
        `Single calls without a web server, ${how}. CPU time of the process for each call, and median duration, in ms, with nothing added to the distance to the database`,
        ({ responseTimes, cpuMsPerRequest: cpu }) =>
          responseTimes?.length && cpu !== undefined
            ? `${cpu.toFixed(3)}, ${digits(quantileOf(responseTimes, 0.5))}`
            : undefined,
      ),
    ),
    ...walNoteOn(
      timed.filter(({ task }) => WRITING_CALLS.some((name) => name === task.name)),
      (ms) =>
        `The kinds of call that write are ${WRITING_CALLS.map((name) => `"${name}"`).join(', ')}. ${noteOnWritingCalls(ms)}`,
    ),
    ...show(
      counted,
      'Single calls: the number of queries, and how many stand in the longest chain',
      numbersOf,
    ),
    ...show(
      counted,
      'Single calls: rows that the database looked at → rows that it returned, and their bytes',
      rowsOf,
    ),
    ...recordsTablesOf(
      'Single calls: records in the answer, and those that each tool loads for it',
      counted,
    ),
  ];
}

/** The queries of each request, and where its time goes. Older files have no queries. */
function queryTablesOf({ measurements }: Run): string[] {
  const counted = measurements.filter(
    (each) => isCounting(each) && !isSlowCase(each) && !isSingleCall(each),
  );
  if (counted.length === 0) return [];
  const labelOf = caseLabelOf;
  // The requests are measured in a random order, so this puts them into that of the counting.
  const placeOf = ({ task, conditions }: Measurement) =>
    counted.findIndex(
      (one) => one.task.name === task.name && one.conditions.shop.name === conditions.shop.name,
    );
  const alone = measurements
    .filter(({ step }) => step === 'alone, little traffic')
    .sort((a, b) => placeOf(a) - placeOf(b));
  const divided = (title: string, some: readonly Measurement[]) =>
    some.length === 0
      ? []
      : [
          tableOf(title, some, labelOf, (_, each) => {
            const same = countedFor(each, counted);
            if (same.some(({ missing }) => missing)) return 'its queries were not counted';
            const parts = partsOf(each, same);
            if (parts === undefined) return undefined;
            const { all, distance, database, app, rest } = parts;
            return `${digits(all)} = ${[distance, database, app].map(digits).join(' + ')} ${rest < 0 ? '-' : '+'} ${Math.abs(rest).toFixed(2)}`;
          }),
        ];
  const [grown, young] = (['grown', 'young'] as const).map((name) =>
    counted.filter(({ conditions }) => conditions.shop.name === name),
  ) as [Measurement[], Measurement[]];
  const inShop = (some: Measurement[]) =>
    some
      .map((each) =>
        [
          serverNameOf(each),
          requestOptionOf(each),
          each.task.name,
          each.conditions.taskSize?.name,
          cellOf(each, numbersOf),
        ].join(),
      )
      .sort()
      .join('\n');
  const isSameInBoth = inShop(grown) === inShop(young);
  const isLeftOut = ({ missing }: Measurement) => missing?.reason === 'left out on purpose';
  const withParts = alone.filter((each) => !isLeftOut(each));
  return [
    tableOf(
      `Queries of each request${isSameInBoth ? ', in both shops' : ''}: their number, and how many of them stand in the longest chain in which each waits for the one before. \`BEGIN\`, \`COMMIT\` and the one that looks up the session count, too`,
      isSameInBoth ? grown : counted,
      labelOf,
      numbersOf,
    ),
    tableOf(
      "Rows that the database looked at for each request → rows that it returned, and their bytes. Some ways pack related records into one row, so these rows can't be compared between tools",
      counted,
      labelOf,
      rowsOf,
    ),
    ...recordsTablesOf(
      'Records in the answer of the server, by model, and those that each tool loads for it, also if the database packed them into the row of another one. "The same" means as many as in the answer. The session of the login check is left out',
      counted,
    ),
    ...divided(
      'Where the time of a request alone goes, 10 per second, in ms: mean response time = distance (the longest chain, times the measured round trip, of which we add 1 ms) + database + CPU time of the app + the rest, which these parts do not explain',
      withParts.filter(isMain),
    ),
    ...divided(
      'Where the time of a request alone goes with the faster options and in the other ways of a single request, in ms and in the same parts',
      withParts.filter((each) => !isMain(each)),
    ),
    ...walNoteOn(
      withParts.filter(({ task }) => isWritingShopRequest(task.name)),
      (ms) => noteOnNotExplained(ms, 'For a request that writes, the rest'),
    ),
  ];
}

/** How the two shops differ. */
function shopsNoteOf({ measurements }: Run): string {
  const about = (name: 'young' | 'grown') => {
    const shop = measurements.find(({ conditions }) => conditions.shop.name === name)?.conditions
      .shop;
    return (
      shop && `${shop.customers} customers with ${shop.ordersPerCustomer} orders each on average`
    );
  };
  return `The young shop has ${about('young')}. The grown shop has ${about('grown')}. Rows are from the grown shop, unless they or their title say otherwise.`;
}

function timedTablesOf(run: Run): string[] {
  const isWhole = (each: Measurement) =>
    each.task.shares !== undefined && each.step !== 'warm-up' && !isSlowCase(each);
  const isAlone = ({ step }: Measurement) => step.startsWith('alone');
  const isMaximum = ({ step }: Measurement) => step.endsWith('maximum');
  const isMaximumOfTable = (each: Measurement) =>
    isMaximum(each) && (isWhole(each) || isAlone(each));
  const throughputOf = ({ perSecond, machine }: Figures) =>
    perSecond === undefined ? undefined : `${perSecond.toFixed(0)}, ${bottleneckOf(machine)}`;
  const hasRate = (each: Measurement) => !('atOnce' in each.load) && !isSlowCase(each);
  return [
    table(
      `Response time in ms: median, and 95th percentile if there are at least ${ANSWERS_FOR_P95} answers`,
      run,
      hasRate,
      ({ responseTimes }) => (responseTimes?.length ? medianAndP95Of(responseTimes) : undefined),
    ),
    table(
      'Maximum throughput: answers per second, and what limited it',
      run,
      isMaximumOfTable,
      throughputOf,
    ),
    table(
      'CPU time of the server in ms for each request',
      run,
      (each) => isAlone(each) || (isWhole(each) && isMaximum(each)),
      ({ cpuMsPerRequest }) => cpuMsPerRequest?.toFixed(2),
    ),
    table(
      `Pauses per minute, and their median length in ms. A pause is a period in which answers took over ${DELAY_THRESHOLD_MS} ms longer than the median of the same request`,
      run,
      isWhole,
      ({ pauses }, seconds) => {
        if (pauses === undefined) return undefined;
        const lengths = pauses.each.map(({ lengthMs }) => lengthMs);
        const length = lengths.length > 0 ? `, ${quantile(lengths, 0.5).toFixed(0)}` : '';
        return `${((lengths.length * 60) / seconds).toFixed(1)}${length}`;
      },
    ),
    ...[false, true].flatMap((ofOneRequest) => {
      const isShown = (each: Measurement) =>
        !isMain(each) && !isSlowCase(each) && isWayOfOneRequest(each.way) === ofOneRequest;
      if (!run.measurements.some(isShown)) return [];
      const [what, how] = ofOneRequest
        ? ['Other ways of a single request', 'the main way → this way']
        : ['Faster options', 'without the option → with it'];
      return [
        optionTable(
          `${what}: response time in ms, median and 95th percentile, ${how}`,
          run,
          (each) => isAlone(each) && hasRate(each),
          ({ responseTimes }) =>
            responseTimes?.length ? medianAndP95Of(responseTimes) : undefined,
          ofOneRequest,
        ),
        optionTable(
          `${what}: maximum throughput in answers per second, and what limited it, ${how}`,
          run,
          isMaximumOfTable,
          throughputOf,
          ofOneRequest,
        ),
        optionTable(
          `${what}: CPU time of the server in ms for each request, ${how}`,
          run,
          (each) => isAlone(each) || isMaximumOfTable(each),
          ({ cpuMsPerRequest }) => cpuMsPerRequest?.toFixed(2),
          ofOneRequest,
        ),
      ];
    }),
    ...mainWayNotesOf(run),
    ...walNoteOn(
      run.measurements.filter(
        ({ step, task }) => step === 'alone, maximum' && isWritingShopRequest(task.name),
      ),
      (ms) => `About the maximum of a request alone that writes: ${noteOnMaximum(ms)}`,
    ),
  ];
}

/** For the terminal. A public page can't name the machine, because a run from elsewhere can have any text there. */
export const tablesWithMachineOf = (run: Run): string =>
  `${plainTextOf(run.machine.processor)}, ${plainTextOf(run.machine.system)}\n\n${tablesOf(run)}`;

/**
 * The median of what was seen in the second half of a quarter of the step, counted from 1. A single value would depend on
 * when the last garbage collection was. Full collections are rare, so what was in use after them is asked of the `whole`
 * quarter.
 */
export function memoryAtQuarter(
  over: readonly MemoryAt[],
  quarter: number,
  seconds: number,
  { whole = false } = {},
): number | undefined {
  const [from, until] = [quarter - (whole ? 1 : 0.5), quarter].map(
    (each) => (each * seconds) / 4,
  ) as [number, number];
  const last = over.filter(({ second }) => second > from && second <= until + 1);
  return last.length > 0
    ? quantile(
        last.map(({ mb }) => mb),
        0.5,
      )
    : undefined;
}

/** If a server ended in the step: what it used at the start and at the end, and why it ended. */
function memoryUntilItsEnd({ reason, observed, failedRequests }: Missing): string | undefined {
  const [first, last] = [observed?.memoryOverTime?.[0], observed?.memoryOverTime?.at(-1)];
  const ranOn = reason === 'the test failed' || failedRequests !== undefined;
  if (ranOn || !first || !last || first === last) return undefined;
  return `${first.mb.toFixed(0)} at the start → ${last.mb.toFixed(0)} after ${digits(last.second / 60)} minutes, then ${NO_FIGURES[reason]}`;
}

function memoryTablesOf({ measurements }: Run): string[] {
  const all = measurements.filter(hasOwnServers);
  const show = (
    title: string,
    some: readonly Measurement[],
    labelOf: (each: Measurement) => string,
    figuresOf: (figures: Figures, each: Measurement) => string | undefined,
    showMissing?: (missing: Missing) => string | undefined,
  ) => (some.length === 0 ? [] : [tableOf(title, some, labelOf, figuresOf, [], showMissing)]);
  const ofTraffic = all.filter(({ step, task }) => step === 'memory' && task.shares);
  const isSteady = ({ load }: Measurement) => 'perSecond' in load && load.perSecond === 100;
  const grown = (
    over: readonly MemoryAt[] | undefined,
    seconds: number,
    options?: { readonly whole: boolean },
  ) => {
    const [half, end] = [2, 4].map((quarter) =>
      memoryAtQuarter(over ?? [], quarter, seconds, options),
    );
    return half === undefined || end === undefined
      ? undefined
      : `${half.toFixed(0)} → ${end.toFixed(0)}`;
  };
  const minutesOf = ({ seconds }: Measurement) => `${digits(seconds / 60)} minutes`;
  const busy = ofTraffic
    .filter(isSteady)
    .map(({ figures, missing }) => (figures ?? missing?.observed)?.sharedCoreBusy)
    .find((each) => each !== undefined);
  return [
    ...show(
      'New servers: median ms from starting the runtime to the first answer that needed the database, and the shortest and the longest. The app is one file',
      all.filter(({ step }) => step === 'cold start'),
      ({ task }) => task.name,
      ({ firstAnswersMs: times }) =>
        times?.length
          ? `${quantile(times, 0.5).toFixed(0)} (${Math.min(...times).toFixed(0)} to ${Math.max(...times).toFixed(0)})`
          : undefined,
    ),
    ...show(
      'Memory of an export of 100,000 order items, in MB: of the new server before it → the most until its end',
      // They are measured in a random order.
      EXPORT_WAYS.flatMap((way) => all.filter((each) => each.way.option === way)),
      (each) => requestOptionOf(each) ?? '',
      ({ memoryMb: before, highestMemoryMb: most }) =>
        before === undefined || most === undefined
          ? undefined
          : `${before.toFixed(0)} → ${most.toFixed(0)}`,
    ),
    ...show(
      'Memory of a server with little traffic, in MB',
      ofTraffic.filter((each) => !isSteady(each)),
      (each) => `after ${minutesOf(each)} at 10 per second`,
      ({ memoryMb }) => memoryMb?.toFixed(0),
      memoryUntilItsEnd,
    ),
    ...show(
      'Memory during steady traffic, in MB: at the end of the second quarter → at the end of the last. This shows a fast leak, and no slow one',
      ofTraffic.filter(isSteady),
      (each) => `${minutesOf(each)} at 100 per second`,
      ({ memoryOverTime }, { seconds }) => grown(memoryOverTime, seconds),
      memoryUntilItsEnd,
    ),
    ...show(
      'Of that, what was still in use right after full garbage collections, in MB, in the same two quarters. Only Node says it',
      ofTraffic.filter((each) => isSteady(each) && each.conditions.runtime.startsWith('Node')),
      (each) => `${minutesOf(each)} at 100 per second`,
      ({ memoryInUse }, { seconds }) =>
        grown(memoryInUse, seconds, { whole: true }) ?? 'too few collections',
    ),
    ...(busy === undefined
      ? []
      : [
          `All these servers shared one core during the steady traffic. It was ${(100 * busy).toFixed(0)}% busy. If it is full, requests can fail because of another server.`,
        ]),
  ];
}

export function tablesOf(run: Run): string {
  const isLate = run.measurements.some(({ figures }) => figures && lateNote(figures) !== '');
  return [
    `Run ${run.id}, on ${run.machine.cores} cores with ${run.machine.memoryGb} GB of memory`,
    ...(run.measurements.every(isCounting)
      ? []
      : timedTablesOf({
          ...run,
          measurements: run.measurements.filter((each) => !hasOwnServers(each)),
        })),
    ...(run.measurements.some(({ conditions }) => conditions.shop.name === 'young')
      ? [shopsNoteOf(run)]
      : []),
    ...queryTablesOf(run),
    ...slowQueryTablesOf(run),
    ...singleCallTablesOf(run),
    ...memoryTablesOf(run),
    ...(isLate
      ? [
          `"Sent late" means that the load generator sent at least 5% of these requests over ${LATE_MS} ms after they were due. The response times include that.`,
        ]
      : []),
  ].join('\n\n');
}
