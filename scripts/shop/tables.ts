import { quantile } from '../report.ts';
import { type Counts, quantileOf, sizeOf } from './counts.ts';
import { DATABASE_CORES, type Figures, type Measurement, type Run } from './results.ts';

const toolOf = ({ tool, conditions }: Measurement) =>
  `${tool.name} (${tool.version}), ${conditions.runtime.split(' ')[0]}`;

function loadOf({ load, conditions, step }: Measurement): string {
  if ('shareOfMaximum' in load) return `${load.shareOfMaximum * 100}% of its maximum`;
  if ('perSecond' in load) return `${load.perSecond} per second`;
  return `${step.startsWith('warm-up') ? 'warm-up' : 'maximum'}, ${conditions.roundTripMs} ms`;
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
export function limitOf(machine: Figures['machine']): string {
  if (machine === undefined) return 'not known';
  const { serverCores, databaseCores, connections } = machine;
  if (serverCores >= 0.95) return 'app';
  if (databaseCores >= 0.85 * DATABASE_CORES) return 'database';
  if (connections && connections.allInUse >= 0.9 * connections.asked) return 'connections';
  return 'not known';
}

/** From when on, the load generator's own delay is a part of the response time that a reader should know. */
const LATE_MS = 5;
const lateOf = ({ sentLate }: Figures) =>
  sentLate && quantileOf(sentLate, 0.95) > LATE_MS ? ' (sent late)' : '';

const failedOf = ({ failed }: Figures) =>
  failed ? ` (${((100 * failed.requests) / failed.of).toFixed(2)}% failed)` : '';

/** In Markdown. The first cell of each row names it. */
export function tableOf(title: string, columns: string[], rows: string[][]): string {
  const lines = [['', ...columns], ['---', ...columns.map(() => '---:')], ...rows];
  return `${title}\n\n${lines.map((line) => `| ${line.join(' | ')} |`).join('\n')}`;
}

/** A row for each task and load, and a column for each tool on each runtime. */
function table(
  title: string,
  run: Run,
  isIn: (each: Measurement) => boolean,
  show: (figures: Figures, seconds: number) => string | undefined,
): string {
  const some = run.measurements.filter(
    (each) => isIn(each) && (each.figures === undefined || show(each.figures, 1) !== undefined),
  );
  const tools = [...new Set(run.measurements.map(toolOf))].sort();
  const rows = Map.groupBy(
    some,
    (each) => `${each.task.name}, ${each.step.startsWith('alone') ? 'alone, ' : ''}${loadOf(each)}`,
  );
  const cells = [...rows].map(([name, each]) => [
    name,
    ...tools.map((tool) => {
      const found = each.find((one) => toolOf(one) === tool);
      if (found?.figures)
        return `${show(found.figures, found.seconds) ?? ''}${failedOf(found.figures)}${lateOf(found.figures)}`;
      return found?.missing?.reason ?? '';
    }),
  ]);
  return tableOf(title, tools, cells);
}

export function tablesOf(run: Run): string {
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
      ({ perSecond, machine }) => `${perSecond.toFixed(0)}, ${limitOf(machine)}`,
    ),
    table(
      'CPU time of the server in ms for each request',
      run,
      (each) => isAlone(each) || (isWhole(each) && isMaximum(each)),
      ({ cpuMs }) => cpuMs?.toFixed(2),
    ),
    table(
      'Pauses per minute, and their median length in ms',
      run,
      isWhole,
      ({ pauses }, seconds) => {
        if (pauses === undefined) return undefined;
        const lengths = pauses.each.map(({ lengthMs }) => lengthMs);
        const length = lengths.length > 0 ? `, ${quantile(lengths, 0.5).toFixed(0)}` : '';
        return `${((lengths.length * 60) / seconds).toFixed(1)}${length}`;
      },
    ),
  ].join('\n\n');
}
