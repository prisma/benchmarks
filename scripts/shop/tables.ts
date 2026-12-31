import { quantile } from '../report.ts';
import { type Counts, quantileOf, sizeOf } from './counts.ts';
import { DELAY_THRESHOLD_MS } from './pauses.ts';
import {
  DATABASE_CORES,
  type Figures,
  type Measurement,
  type Missing,
  type Run,
} from './results.ts';

const toolOf = ({ tool, conditions }: Measurement) =>
  `${tool.name} (${tool.version}), ${conditions.runtime.split(' ')[0]}`;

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
};

/** In Markdown. The first cell of each row names it. */
export function markdownTable(title: string, columns: string[], rows: string[][]): string {
  const lines = [['', ...columns], ['---', ...columns.map(() => '---:')], ...rows];
  return `${title}\n\n${lines.map((line) => `| ${line.join(' | ')} |`).join('\n')}`;
}

/** The name of a row. */
const rowOf = (each: Measurement) =>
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
  const rows = Map.groupBy(some, rowOf);
  const cells = [...rows].map(([name, each]) => [
    name,
    ...tools.map((tool) =>
      cellOf(
        each.find((one) => toolOf(one) === tool),
        show,
      ),
    ),
  ]);
  return markdownTable(title, tools, cells);
}

/** Each faster option after the main way of the same tool: a row for each task, and a column for each option. */
function optionTable(
  title: string,
  run: Run,
  isIn: (each: Measurement) => boolean,
  show: (figures: Figures) => string | undefined,
): string {
  const some = run.measurements.filter(isIn);
  const options = Map.groupBy(
    some.filter((each) => !isMain(each)),
    (each) => `${toolOf(each)}, ${each.way.option}`,
  );
  const columns = [...options].sort(([a], [b]) => a.localeCompare(b));
  const rows = [...new Set(columns.flatMap(([, each]) => each.map(rowOf)))].map((row) => [
    row,
    ...columns.map(([, each]) => {
      const faster = each.find((one) => rowOf(one) === row);
      if (faster === undefined) return '';
      const main = some.find(
        (one) => isMain(one) && rowOf(one) === row && toolOf(one) === toolOf(faster),
      );
      return `${cellOf(main, show)} → ${cellOf(faster, show)}`;
    }),
  ]);
  return markdownTable(
    title,
    columns.map(([name]) => name),
    rows,
  );
}

export function tablesOf(run: Run): string {
  const isLate = run.measurements.some(({ figures }) => figures && lateNote(figures) !== '');
  const isWhole = ({ step, task }: Measurement) => task.shares !== undefined && step !== 'warm-up';
  const isAlone = ({ step }: Measurement) => step.startsWith('alone');
  const isMaximum = ({ step }: Measurement) => step.endsWith('maximum');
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
      (each) => isMaximum(each) && (isWhole(each) || isAlone(each)),
      ({ perSecond, machine }) => `${perSecond.toFixed(0)}, ${bottleneckOf(machine)}`,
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
            'Faster options: median response time in ms, of the main way → with the option',
            run,
            (each) => isAlone(each) && hasRate(each),
            ({ responseTimes }) =>
              responseTimes?.length ? digits(quantileOf(responseTimes, 0.5)) : undefined,
          ),
          optionTable(
            'Faster options: maximum throughput in answers per second, of the main way → with the option',
            run,
            (each) => isMaximum(each) && (isWhole(each) || isAlone(each)),
            ({ perSecond }) => perSecond.toFixed(0),
          ),
        ]),
    ...(isLate
      ? [
          `"Sent late" means that the load generator sent at least 5% of these requests over ${LATE_MS} ms after they were due. The response times include that.`,
        ]
      : []),
  ].join('\n\n');
}
