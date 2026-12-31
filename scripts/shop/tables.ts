import { quantile } from '../report.ts';
import { quantileOf } from './counts.ts';
import type { Figures, Measurement, Run } from './results.ts';

const toolOf = ({ tool, conditions }: Measurement) =>
  `${tool.name} (${tool.version}), ${conditions.runtime.split(' ')[0]}`;

function loadOf({ load, conditions, step }: Measurement): string {
  if ('shareOfMaximum' in load) return `${load.shareOfMaximum * 100}% of its maximum`;
  if ('perSecond' in load) return `${load.perSecond} per second`;
  return `${step.startsWith('warm-up') ? 'warm-up' : 'maximum'}, ${conditions.roundTripMs} ms`;
}

const digits = (value: number) => (value < 10 ? value.toFixed(2) : value.toFixed(0));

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
      if (found?.figures) return show(found.figures, found.seconds) ?? '';
      return found?.missing?.reason ?? '';
    }),
  ]);
  const lines = [['', ...tools], ['---', ...tools.map(() => '---:')], ...cells];
  return `${title}\n\n${lines.map((line) => `| ${line.join(' | ')} |`).join('\n')}`;
}

export function tablesOf(run: Run): string {
  const isWhole = ({ step, task }: Measurement) => task.shares !== undefined && step !== 'warm-up';
  const isAlone = ({ step }: Measurement) => step.startsWith('alone');
  const isMaximum = ({ step }: Measurement) => step.endsWith('maximum');
  const hasRate = ({ step }: Measurement) => !step.endsWith('maximum') && step !== 'warm-up';
  const { processor, cores, memoryGb, system } = run.machine;
  return [
    `Run ${run.id}, on ${processor} (${cores} cores, ${memoryGb} GB), ${system}`,
    table('Response time in ms: median, and 95th percentile', run, hasRate, ({ responseTimes }) =>
      responseTimes?.length
        ? `${digits(quantileOf(responseTimes, 0.5))}, ${digits(quantileOf(responseTimes, 0.95))}`
        : undefined,
    ),
    table(
      'Maximum throughput: answers per second',
      run,
      (each) => isMaximum(each) && (isWhole(each) || isAlone(each)),
      ({ perSecond }) => perSecond.toFixed(0),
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
