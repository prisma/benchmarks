import { quantile } from '../report.ts';
import { type Counts, meanOf, quantileOf, sizeOf } from './counts.ts';
import { DELAY_THRESHOLD_MS } from './pauses.ts';
import {
  DATABASE_CORES,
  type Figures,
  type Measurement,
  type Missing,
  type Run,
  toolNameOf,
} from './results.ts';

const toolOf = ({ tool, conditions }: Measurement) =>
  `${toolNameOf(tool)}, ${conditions.runtime.split(' ')[0]}`;

const isCounting = ({ step }: Measurement) => step === 'counting queries';

const isMain = ({ way }: Measurement) => way.role === 'main';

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
  (sizeOf(times) >= 200 ? `, ${digits(quantileOf(times, 0.95))}` : '');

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
): string {
  if (measurement?.missing) return NO_FIGURES[measurement.missing.reason];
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

/** A column for each faster option. Each cell shows the main way of the same tool → the option. */
function optionTable(
  title: string,
  run: Run,
  isIn: (each: Measurement) => boolean,
  show: (figures: Figures) => string | undefined,
): string {
  const some = run.measurements.filter(isIn);
  const optionOf = (each: Measurement) => `${toolOf(each)}, ${each.way.option}`;
  const faster = some.filter((each) => !isMain(each));
  const columns = [...new Set(faster.map(optionOf))].sort();
  const rows = [...Map.groupBy(faster, rowLabel)].map(([name, each]) => {
    const mains = some.filter((one) => isMain(one) && rowLabel(one) === name);
    return [
      name,
      ...columns.map((column) => {
        const option = theOnly(each, optionOf, column);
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

/** The name of a way, with the runtime last. */
const wayOf = ({ tool, way, conditions }: Measurement) =>
  [toolNameOf(tool), way.option, conditions.runtime.split(' ')[0]].filter(Boolean).join(', ');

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

/** The queries of each request, and where its time goes. Older files have no queries. */
function queryTablesOf({ measurements }: Run): string[] {
  const counted = measurements.filter(isCounting);
  if (counted.length === 0) return [];
  const tableOf = (
    title: string,
    some: readonly Measurement[],
    labelOf: (each: Measurement) => string,
    show: (figures: Figures, each: Measurement) => string | undefined,
  ) =>
    clientTable(
      title,
      [...Map.groupBy(some, wayOf)]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, all]) => ({
          name,
          cells: Object.fromEntries(
            all.map((each) => [labelOf(each), cellOf(each, (figures) => show(figures, each))]),
          ),
        })),
    );
  const labelOf = ({ task, conditions }: Measurement) =>
    [
      task.name,
      conditions.taskSize?.name,
      conditions.shop.name === 'young' ? 'young shop' : undefined,
    ]
      .filter(Boolean)
      .join(', ');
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
            const same = counted.filter(
              (one) =>
                wayOf(one) === wayOf(each) &&
                one.task.name === each.task.name &&
                one.conditions.shop.name === each.conditions.shop.name,
            );
            if (same.some(({ missing }) => missing)) return 'its queries were not counted';
            const parts = partsOf(each, same);
            if (parts === undefined) return undefined;
            const { all, distance, database, app, rest } = parts;
            return `${digits(all)} = ${[distance, database, app].map(digits).join(' + ')} ${rest < 0 ? '-' : '+'} ${Math.abs(rest).toFixed(2)}`;
          }),
        ];
  const numbersOf = ({ queries }: Figures) =>
    queries && numberAndChain(queries.statements.length, queries.longestChain);
  const [grown, young] = (['grown', 'young'] as const).map((name) =>
    counted.filter(({ conditions }) => conditions.shop.name === name),
  ) as [Measurement[], Measurement[]];
  const inShop = (some: Measurement[]) =>
    some
      .map((each) =>
        [
          wayOf(each),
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
      'Rows that the database looked at for each request → rows that it returned, and their bytes. Some ways pack related records into one row, so compare the tools by the bytes',
      counted,
      labelOf,
      ({ queries }) =>
        queries &&
        `${sum(queries.statements.map(({ rowsLookedAt = 0 }) => rowsLookedAt))} → ${sum(queries.statements.map(({ rowsReturned }) => rowsReturned))}, ${sum(queries.statements.map(({ bytesReturned }) => bytesReturned))} bytes`,
    ),
    ...divided(
      'Where the time of a request alone goes, 10 per second, in ms: mean response time = distance (the longest chain, times the measured round trip, of which we add 1 ms) + database + CPU time of the app + the rest, which these parts do not explain',
      withParts.filter(isMain),
    ),
    ...divided(
      'The same for the faster options',
      withParts.filter((each) => !isMain(each)),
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
  const isWhole = ({ step, task }: Measurement) => task.shares !== undefined && step !== 'warm-up';
  const isAlone = ({ step }: Measurement) => step.startsWith('alone');
  const isMaximum = ({ step }: Measurement) => step.endsWith('maximum');
  const isMaximumOfTable = (each: Measurement) =>
    isMaximum(each) && (isWhole(each) || isAlone(each));
  const throughputOf = ({ perSecond, machine }: Figures) =>
    perSecond === undefined ? undefined : `${perSecond.toFixed(0)}, ${bottleneckOf(machine)}`;
  const hasRate = ({ load }: Measurement) => !('atOnce' in load);
  return [
    table(
      'Response time in ms: median, and 95th percentile if there are at least 200 answers',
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
    ...(run.measurements.every(isMain)
      ? []
      : [
          optionTable(
            'Faster options: response time in ms, median and 95th percentile, without the option → with it',
            run,
            (each) => isAlone(each) && hasRate(each),
            ({ responseTimes }) =>
              responseTimes?.length ? medianAndP95Of(responseTimes) : undefined,
          ),
          optionTable(
            'Faster options: maximum throughput in answers per second, and what limited it, without the option → with it',
            run,
            isMaximumOfTable,
            throughputOf,
          ),
          optionTable(
            'Faster options: CPU time of the server in ms for each request, without the option → with it',
            run,
            (each) => isAlone(each) || isMaximumOfTable(each),
            ({ cpuMsPerRequest }) => cpuMsPerRequest?.toFixed(2),
          ),
          ...mainWayNotesOf(run),
        ]),
  ];
}

export function tablesOf(run: Run): string {
  const isLate = run.measurements.some(({ figures }) => figures && lateNote(figures) !== '');
  const { processor, cores, memoryGb, system } = run.machine;
  return [
    `Run ${run.id}, on ${processor} (${cores} cores, ${memoryGb} GB), ${system}`,
    ...(run.measurements.every(isCounting) ? [] : timedTablesOf(run)),
    ...(run.measurements.some(({ conditions }) => conditions.shop.name === 'young')
      ? [shopsNoteOf(run)]
      : []),
    ...queryTablesOf(run),
    ...(isLate
      ? [
          `"Sent late" means that the load generator sent at least 5% of these requests over ${LATE_MS} ms after they were due. The response times include that.`,
        ]
      : []),
  ].join('\n\n');
}
