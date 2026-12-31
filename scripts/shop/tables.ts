import { quantile } from '../report.ts';
import { type Counts, quantileOf, sizeOf } from './counts.ts';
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

/** How the two shops differ. */
function shopsNoteOf({ measurements }: Run): string {
  const about = (name: 'young' | 'grown') => {
    const shop = measurements.find(({ conditions }) => conditions.shop.name === name)?.conditions
      .shop;
    return (
      shop && `${shop.customers} customers with ${shop.ordersPerCustomer} orders each on average`
    );
  };
  return `The young shop has ${about('young')}. All other rows are from the grown shop, with ${about('grown')}.`;
}

export function tablesOf(run: Run): string {
  const isLate = run.measurements.some(({ figures }) => figures && lateNote(figures) !== '');
  const isWhole = ({ step, task }: Measurement) => task.shares !== undefined && step !== 'warm-up';
  const isAlone = ({ step }: Measurement) => step.startsWith('alone');
  const isMaximum = ({ step }: Measurement) => step.endsWith('maximum');
  const isMaximumOfTable = (each: Measurement) =>
    isMaximum(each) && (isWhole(each) || isAlone(each));
  const throughputOf = ({ perSecond, machine }: Figures) =>
    `${perSecond.toFixed(0)}, ${bottleneckOf(machine)}`;
  const hasRate = ({ step }: Measurement) => !step.endsWith('maximum') && step !== 'warm-up';
  const { processor, cores, memoryGb, system } = run.machine;
  return [
    `Run ${run.id}, on ${processor} (${cores} cores, ${memoryGb} GB), ${system}`,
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
    ...(run.measurements.some(({ conditions }) => conditions.shop.name === 'young')
      ? [shopsNoteOf(run)]
      : []),
    ...(isLate
      ? [
          `"Sent late" means that the load generator sent at least 5% of these requests over ${LATE_MS} ms after they were due. The response times include that.`,
        ]
      : []),
  ].join('\n\n');
}
