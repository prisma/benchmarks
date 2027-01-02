/**
 * Writes an answer as Markdown. It takes everything from the answer and adds no figure and no verdict. All that the
 * data hold stands here, too, if need be in the words of `WORDS`.
 */
import type { Kind, NightCounts, Spread, State } from '../verdicts.ts';
import type {
  Answer,
  Comparison,
  FrontPage,
  Part,
  ShownCode,
  ShownFigure,
  ShownWay,
  Tool,
  UnderLoad,
  ViewAnswer,
  WithoutComparison,
} from './form.ts';

/** How the text says what the data name. */
export const WORDS: Readonly<Record<string, string>> = {
  'fails at this load': 'fails at this load',
  'above 80% of its maximum': "this load is above 80% of the tool's maximum",
  'no median': 'no median, because half of the nights or more were too much for the tool',
  'its server does not run': 'its server never starts, or ends in its warm-up',
  'its server did not run': 'its server never started, or ended in its warm-up',
  'no result': 'no result',
  'the tool failed': 'failed',
  'ran out of memory': 'its server ran out of memory',
  'stopped to leave memory for the others':
    'its server had grown most and was stopped, to leave memory for the others',
  'above 80% of the maximum': "the load was above 80% of the tool's maximum",
  'the test failed': 'the test itself failed',
  'wrong answers': 'its answers were wrong',
  'not measured': 'nothing was sent, because of an earlier step',
  'left out on purpose': 'left out on purpose',
  'not installed': 'it could not be installed',
  worst: 'A night that was too much for a tool counts as worse than every measured one',
  skipped: 'A night that says nothing about the speed of a tool is skipped',
  app: 'the app',
  database: 'the database',
  connections: 'the connections',
  unknown: 'not known',
  responseTime: 'Median response time',
  responseTimeUnderLoad: 'Median response time',
  cpuTime: 'CPU time of a request',
  cpuTimeWholeTrafficMaximum: 'CPU time of a request',
  maximumWholeTraffic: 'Maximum throughput',
  maximumAlone: 'Maximum throughput',
  p95: '95th percentile',
  grown: 'The grown shop',
  young: 'The young shop',
  medianMs: 'median response time',
  requestsPerSecond: 'most answers',
};
const wordsFor = (name: string) => WORDS[name] ?? name;

const number = (value: number) => value.toLocaleString('en', { maximumFractionDigits: 3 });
const dateText = (date: string) =>
  new Date(date).toLocaleDateString('en-GB', {
    ...{ day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' },
  });
const listed = (all: readonly string[]) =>
  all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
const nightsOf = (n: number) => `${n} ${n === 1 ? 'night' : 'nights'}`;
const capital = (text: string) => text.slice(0, 1).toUpperCase() + text.slice(1);
const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

/** The version of Prisma begins with the number that its name has, so it isn't said twice. */
const toolText = ({ name, version, released }: Tool) => {
  const shown = name.startsWith('Prisma') && version !== 'unknown' ? 'Prisma' : name;
  return `${shown === 'pg' ? '`pg`' : shown} ${version}${released ? '' : ' (not released)'}`;
};

const table = (columns: readonly string[], rows: readonly (readonly string[])[]): string =>
  [columns, columns.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
const labelOf = ({ tool, way }: { readonly tool: Tool; readonly way: ShownWay }) =>
  `${toolText(tool)}, ${way.name}`;
const sideText = (tool: Tool, way: string | undefined) =>
  way === undefined ? toolText(tool) : `${toolText(tool)}, ${way}`;

/** The record's place in the results of the newest night. An older night is named. */
const recordText = (source: string | undefined, resultsFile: string) => {
  if (source === undefined) return '';
  const [file = '', place = ''] = source.split('#/measurements/');
  return file === resultsFile ? place : `${place} of ${file}`;
};

const spreadText = ({ median, lowestNight, highestNight }: Spread, unit = '') =>
  lowestNight === highestNight && median === lowestNight
    ? `${number(median)}${unit}`
    : `${number(median)}${unit} (${number(lowestNight)} to ${number(highestNight)})`;

/** Such as "failed on 2 of 7 nights". */
function nightsText({ valid, of, withoutFigure }: NightCounts): string {
  const all =
    valid +
    withoutFigure.reduce((n, each) => n + (each.countsAs === 'skipped' ? each.nights : 0), 0);
  const reasons = withoutFigure.map(({ reason, nights, countsAs }) =>
    countsAs === 'worst'
      ? `${wordsFor(reason)} on ${nights} of ${nightsOf(valid)}`
      : `no figure on ${nights} of ${nightsOf(all)}: ${wordsFor(reason)}`,
  );
  return [`${valid} of ${of}`, ...reasons].join('; ');
}

const stateText = ({ state }: { readonly state: State }) => `**${wordsFor(state)}**`;

interface Column {
  readonly title: string;
  cell(each: ShownFigure): string | undefined;
}

/** Only the columns that some tool has something in. */
function figuresTable(
  figures: readonly ShownFigure[],
  resultsFile: string,
  first: readonly Column[] = [],
): string {
  const of =
    (show: (each: ShownFigure) => Spread | undefined, unit = '') =>
    (each: ShownFigure) => {
      const spread = show(each);
      return spread && spreadText(spread, unit);
    };
  const columns: Column[] = [
    ...first,
    { title: 'Way', cell: ({ way }) => way.name },
    { title: 'Role', cell: ({ way }) => way.role },
    { title: 'Sent per second', cell: of((each) => each.sentPerSecond) },
    { title: 'The whole traffic, answers per second', cell: of((each) => each.trafficPerSecond) },
    {
      title: 'Answers per second',
      cell: (each) =>
        each.requestsPerSecond &&
        `${each.atLeast ? 'at least ' : ''}${spreadText(each.requestsPerSecond)}`,
    },
    { title: 'Limited by', cell: ({ limitedBy }) => limitedBy && wordsFor(limitedBy) },
    { title: 'Median response time', cell: of((each) => each.responseTimeMs, ' ms') },
    {
      title: '95th percentile',
      cell: ({ responseTimeMs: time }) =>
        time?.p95 &&
        `${spreadText(time.p95, ' ms')}${time.p95.nights === undefined ? '' : `, from ${nightsOf(time.p95.nights)}`}`,
    },
    { title: 'CPU time', cell: of((each) => each.cpuMs, ' ms') },
    {
      title: 'Pauses per minute, and their median length',
      cell: ({ pauses }) =>
        pauses &&
        [
          spreadText(pauses.perMinute),
          ...(pauses.medianLengthMs ? [spreadText(pauses.medianLengthMs, ' ms')] : []),
        ].join(', '),
    },
    {
      title: 'Highest memory',
      cell: ({ highestMemoryMb: most }) =>
        most &&
        `${spreadText(most, ' MB')}${most.nights ? ` (valid nights here: ${nightsText(most.nights)})` : ''}`,
    },
    {
      title: 'Queries, average',
      cell: ({ averageQueries }) =>
        averageQueries === undefined ? undefined : number(averageQueries),
    },
    {
      title: 'Failed requests',
      cell: ({ failedRequestsPercent: some }) =>
        some && `up to ${number(some.highestNight)}%, on ${nightsOf(some.nights)}`,
    },
    {
      title: 'Held the load',
      cell: ({ nights }) =>
        nights.held === undefined ? undefined : `on ${nights.held} of ${nightsOf(nights.valid)}`,
    },
    {
      title: 'Valid nights',
      cell: ({ nights }) =>
        `${nightsText(nights)}${nights.newest === undefined ? '' : `; the newest is that of ${dateText(nights.newest)}`}`,
    },
    { title: 'Record', cell: ({ source }) => recordText(source, resultsFile) },
  ];
  const isEmpty = ({ cell }: Column) => figures.every((each) => cell(each) === undefined);
  const shown = columns.filter((each) => !isEmpty(each));
  const firstFigure = shown.findIndex(
    ({ title }) => !['Runtime', 'Distance', 'Way', 'Role'].includes(title),
  );
  return table(
    ['Tool', ...shown.map(({ title }) => title)],
    figures.map((each) => [
      toolText(each.tool),
      ...shown.map(({ cell }, i) => {
        const text = cell(each);
        if (each.state !== 'measured' && i === firstFigure) return stateText(each);
        return text ?? '';
      }),
    ]),
  );
}

const runtimeColumn: Column = { title: 'Runtime', cell: ({ runtime }) => runtime };

/** What the tables of figures need said about them, such as what an unreleased build is. */
function notesOnFigures(figures: readonly ShownFigure[]): string {
  const some = figures.filter(({ state }) => state === 'measured');
  const hasRange = some.some(({ responseTimeMs: a, requestsPerSecond: b, cpuMs: c }) =>
    [a, b, c].some((each) => each && each.lowestNight !== each.highestNight),
  );
  const counted = new Set(
    figures.flatMap(({ nights }) => nights.withoutFigure.map(({ countsAs }) => countsAs)),
  );
  const builds = [
    ...new Map(
      figures.flatMap(({ tool }) => (tool.released ? [] : [[tool.version, tool] as const])),
    ).values(),
  ];
  const plain = [
    ...new Map(
      figures.flatMap(({ tool, way }) =>
        way.mainWayFor ? [[labelOf({ tool, way }), { tool, way }] as const] : [],
      ),
    ).values(),
  ];
  return [
    'The main way is how users of the tool do it, as its documentation teaches.',
    ...(some.every(({ nights }) => nights.valid <= 1)
      ? ['These figures come from a single night, so they do not show how much the nights differ.']
      : [
          hasRange
            ? 'Each figure is the median of the nights. The lowest and the highest night stand in brackets.'
            : 'The lowest and the highest night are the same as the median.',
          ...(counted.size === 0 ? ['No night was without a figure.'] : []),
        ]),
    ...[...counted].map(wordsFor),
    some.some(({ failedRequestsPercent: failed }) => failed)
      ? 'Failed requests are in no other figure. If over 1% fail on a night, it has no figures.'
      : 'No request failed in these figures.',
    ...(figures.some(({ nights }) => nights.held !== undefined)
      ? [
          'A server held the load on a night if at most 1% of its requests failed, and no answers were delayed for over 2 seconds without a break. A disturbance of the machine can be enough here, with every tool, so these numbers of nights are not for comparing tools.',
        ]
      : []),
    ...(figures.some(({ atLeast }) => atLeast)
      ? [
          '"At least" means that the app was not what limited it, so the tool could answer more with another database.',
        ]
      : []),
    ...(some.some((each) => each.requestsPerSecond && each.responseTimeMs)
      ? [
          'At its maximum, each tool has another load, so these response times are not for comparing tools.',
        ]
      : []),
    ...(figures.some(({ highestMemoryMb }) => highestMemoryMb)
      ? [
          'The highest memory is the most that the server had in use since it started, with the same traffic. A night on which the server ended in this step counts as worse than every measured one, and one on which only requests failed is skipped.',
        ]
      : []),
    ...(figures.some(({ pauses }) => pauses)
      ? [
          'A pause is a period in which answers took over 30 ms longer than the median of the same request.',
        ]
      : []),
    ...plain.map(
      ({ tool, way }) =>
        `${toolText(tool)} with ${way.name} sends ${listed((way.mainWayFor ?? []).map((each) => `"${each}"`))} as in the main way. We chose this setting. What the option does to this request alone stands below.`,
    ),
    ...builds.map(({ name, version, builtOn, commit, versions }) =>
      [
        `${toolText({ name, version, released: true })} is an unreleased build`,
        ...(builtOn === undefined ? [] : [`built on ${builtOn}`]),
        ...(commit === undefined ? [] : [`of commit \`${commit}\``]),
        ...(versions ? [`and its nights mix the builds ${listed(versions)}`] : []),
      ].join(', '),
    ),
  ]
    .map(sentence)
    .join(' ');
}

const UNITS: Record<Kind, string> = {
  responseTime: ' ms',
  responseTimeUnderLoad: ' ms',
  cpuTime: ' ms',
  cpuTimeWholeTrafficMaximum: ' ms',
  maximumWholeTraffic: ' per second',
  maximumAlone: ' per second',
};
const BETTER: Record<Kind, readonly [better: string, worse: string]> = {
  responseTime: ['faster', 'slower'],
  responseTimeUnderLoad: ['faster', 'slower'],
  cpuTime: ['less CPU time', 'more CPU time'],
  cpuTimeWholeTrafficMaximum: ['less CPU time', 'more CPU time'],
  maximumWholeTraffic: ['more throughput', 'less throughput'],
  maximumAlone: ['more throughput', 'less throughput'],
};
const directionText = (kind: Kind, direction: 'better' | 'worse') =>
  BETTER[kind][direction === 'better' ? 0 : 1];

const mediansText = (
  { of, with: other }: { readonly of: number | null; readonly with: number | null },
  unit: string,
) =>
  of === null && other === null
    ? 'none'
    : `${of === null ? 'none' : number(of)} and ${other === null ? 'none' : number(other)}${unit}`;

function becauseText({ because, nights }: Comparison): string {
  if (!because) return '';
  const { tool, way, state, nights: bad } = because;
  return `${way === undefined ? tool : `${tool}, ${way}`}: ${wordsFor(state)}, on ${bad} of ${nightsOf(nights.valid)}`;
}

function resultText(each: Comparison): string {
  const { result, direction, ratio, lowestRatio, highestRatio, nights, figure, lastVerdict } = each;
  const ratios =
    ratio === null
      ? ''
      : `, a ratio of ${number(ratio)} (single nights ${number(lowestRatio ?? ratio)} to ${number(highestRatio ?? ratio)}), ${nights.valid} of ${nights.needed} nights`;
  const main =
    result === 'too few nights'
      ? `too few nights: ${nights.valid} of ${nights.needed}`
      : result === 'no figure'
        ? `no figure: ${becauseText(each)}`
        : direction
          ? `**${result}: ${directionText(figure, direction)}**${ratios}`
          : `${result}${ratios}`;
  const before =
    lastVerdict &&
    `The last verdict, of ${lastVerdict.night} for ${lastVerdict.versions.join(' and ')}, was ${lastVerdict.result}${lastVerdict.direction ? `: ${directionText(figure, lastVerdict.direction)}` : ''}, a ratio of ${number(lastVerdict.ratio)} ([answer](${lastVerdict.address}))`;
  return [main, ...(before ? [before] : [])].join('. ');
}

const isMaximum = ({ figure }: Comparison) => figure.startsWith('maximum');

/** The limits of each kind of figure stand once, below. */
function comparisonsText(
  comparisons: readonly Comparison[],
  without: readonly WithoutComparison[],
  place?: (each: Comparison) => string,
): string {
  const withRuntime = comparisons.some(({ runtime }) => runtime !== undefined);
  const maxima = comparisons.some(isMaximum);
  const rows = comparisons.map((each) => [
    sideText(each.of, each.ofWay),
    ...(place ? [place(each)] : []),
    ...(withRuntime ? [each.runtime ?? ''] : []),
    sideText(each.with, each.withWay),
    wordsFor(each.figure),
    `${mediansText(each.medians, UNITS[each.figure])}${each.ownMedians ? ` (from its own nights, each has ${mediansText(each.ownMedians, UNITS[each.figure])})` : ''}`,
    ...(maxima
      ? [
          each.limitedBy
            ? `${wordsFor(each.limitedBy.of)}, and ${wordsFor(each.limitedBy.with)}`
            : '',
          each.errs ?? '',
        ]
      : []),
    resultText(each),
  ]);
  const limits = new Map(
    comparisons.flatMap(({ figure, limit }) => (limit ? [[figure, limit] as const] : [])),
  );
  const notes = [
    ...[...limits].map(
      ([kind, { percent, atLeastMs }]) =>
        `${wordsFor(kind)}: a difference counts from over ${percent}%${atLeastMs === undefined ? '' : ` and ${atLeastMs} ms`} on`,
    ),
    ...(comparisons.some(({ ratio }) => ratio !== null)
      ? [
          'Ratios and verdicts are worked out from the medians before they are rounded. "No clear difference" does not say that the two are equal. A ratio is the larger median divided by the smaller one, and below 1 on a night on which the two were the other way round',
        ]
      : []),
    ...(comparisons.some(({ ownMedians }) => ownMedians)
      ? [
          "Compared are the nights that are valid for both. So these medians can differ from those above, which come from each tool's own nights",
        ]
      : []),
    ...(comparisons.some(({ errs }) => errs)
      ? [
          'Where the app did not limit a maximum, the tool could answer more with another database. So the ratio errs for the tool that is named: it looks better than it is',
        ]
      : []),
    ...(comparisons.length > 0 && comparisons.every(({ lastVerdict }) => lastVerdict === null)
      ? ['No earlier night had a verdict on these either']
      : []),
    ...without.map(
      ({ tool, figure, reason }) =>
        `Not compared: ${tool ? toolText(tool) : wordsFor(figure ?? '')}, ${reason}`,
    ),
  ];
  const compared =
    rows.length === 0
      ? 'Nothing is compared here.'
      : table(
          [
            'Tool',
            ...(place ? ['Request'] : []),
            ...(withRuntime ? ['Runtime'] : []),
            ...['Compared with', 'Figure', 'Medians of their common nights'],
            ...(maxima ? ['Limited by', 'The ratio errs'] : []),
            'Result',
          ],
          rows,
        );
  return [compared, notes.map(sentence).join(' ')].filter(Boolean).join('\n\n');
}

/** What the two versions of Prisma beside each other come to, in a sentence. */
function verdictSentence({ comparisons }: Pick<Part, 'comparisons'>): string {
  const found = comparisons.find(
    (each) =>
      each.of.name !== each.with.name && each.figure !== 'cpuTime' && each.with.name !== 'pg',
  );
  if (!found) return '';
  const [one, other] = [toolText(found.of), toolText(found.with)];
  const { result, direction, ratio } = found;
  if (result === 'too few nights') {
    return `There are too few nights to call one of them ${isMaximum(found) ? 'better' : 'faster'}.`;
  }
  if (result === 'no clear difference')
    return `There is no clear difference between ${one} and ${other}.`;
  if (result === 'no figure')
    return `The two versions of Prisma can't be compared: ${becauseText(found)}.`;
  if (direction === null || ratio === null) {
    return 'There is no verdict on this kind of figure, so none of them counts as faster.';
  }
  const times = ratio.toLocaleString('en', { maximumFractionDigits: 2 });
  const [better, worse] = direction === 'better' ? [one, other] : [other, one];
  if (!isMaximum(found))
    return `${worse} clearly takes longer: ${times} times as long as ${better}.`;
  const winner = direction === 'better' ? found.of.name : found.with.name;
  const errs =
    found.errs === undefined
      ? ''
      : found.errs === 'either way'
        ? ' This ratio can err either way, because the app limited neither of the two.'
        : found.errs === `for ${winner}`
          ? ` This ratio flatters ${winner}, because the app did not limit ${worse}, which could answer more with another database.`
          : ` The real ratio may be larger, because the app did not limit ${better}, which could answer more with another database.`;
  return `${better} clearly answers more: ${times} times as many requests per second as ${worse}.${errs}`;
}

/** What the main way of each released tool takes, or why there is no figure. */
function headline(
  { figures }: Pick<Part, 'figures'>,
  task: string,
  runtime: string,
  isOnlyRequest: boolean,
): string {
  const mains = figures.filter(({ tool, way }) => tool.released && way.role === 'main');
  const texts = mains.map((each) => {
    const { requestsPerSecond: most, responseTimeMs: time, atLeast, nights } = each;
    const load = each.sentPerSecond ?? each.trafficPerSecond;
    const at = load
      ? ` at ${number(load.median)} requests per second of the whole traffic${nights.held === undefined ? '' : `, held on ${nights.held} of ${nightsOf(nights.valid)}`}`
      : '';
    const shown = most
      ? `${atLeast ? 'at least ' : ''}${number(most.median)} requests per second`
      : time
        ? `${number(time.median)} ms${at}`
        : wordsFor(each.state);
    return `${toolText(each.tool)}: ${shown}`;
  });
  const what = mains.some((each) => each.requestsPerSecond)
    ? 'The most that one server answers'
    : `The median response time of ${isOnlyRequest ? task : `${task} among all others`}`;
  const hasLoads = mains.some((each) => each.sentPerSecond ?? each.trafficPerSecond);
  return hasLoads
    ? `**Each tool had another load, so these times are not for comparing tools. ${what}, on ${runtime}: ${texts.join('; ')}.**`
    : `**${what}, on ${runtime}: ${texts.join('; ')}.**`;
}

const shareText = (shares: Readonly<Partial<Record<string, number>>>) =>
  Object.entries(shares)
    .map(([task, percent]) => `${task} ${percent}%`)
    .join(', ');

function conditionsText(conditions: ViewAnswer['conditions']): string {
  const { runtime, runtimes, database, shop, roundTripMs, load, alsoMeasuredWith } = conditions;
  const sizes = shop && [
    `${number(shop.customers)} customers with ${number(shop.ordersPerCustomer)} orders each on average`,
    `${number(shop.products)} products with ${number(shop.reviewsPerProduct)} reviews each`,
    ...(shop.openOrders === undefined ? [] : [`${number(shop.openOrders)} open orders`]),
    ...(shop.customersWithLongHistory === 0 && shop.productsInLargeCategory === 0
      ? ['0 further customers with long histories, and a further category of 0 products']
      : [
          `${number(shop.customersWithLongHistory)} further customers with long histories, and a further category of ${number(shop.productsInLargeCategory)} products`,
        ]),
  ];
  const loadText =
    load &&
    ('perSecond' in load && !('shareOfMaximum' in load)
      ? `${load.perSecond} requests per second`
      : 'shareOfMaximum' in load
        ? `${load.shareOfMaximum * 100}% of each tool's own maximum`
        : `As many requests as possible, with ${'atOnce' in load ? load.atOnce : ''} always under way`);
  return [
    `**Conditions:** ${listed([...(runtimes ?? [runtime ?? '']), database ?? ''])}${roundTripMs === undefined ? '' : `, ${roundTripMs} ms away, there and back`}, with ${conditions.connections} connections`,
    ...(alsoMeasuredWith ? [`Some of the nights had ${listed(alsoMeasuredWith)}`] : []),
    `${conditions.serverCores} CPU core and ${conditions.serverMemoryGb} GB of memory for the server that runs the app, on ${conditions.machine}`,
    ...(conditions.minWalWriteMs === undefined
      ? []
      : [
          `A commit in PostgreSQL waits until its write-ahead log (WAL) is on disk. Our database is in memory, so we make each such write take at least ${conditions.minWalWriteMs} ms, as on a network disk`,
        ]),
    ...(loadText ? [loadText] : []),
    `A request that takes over ${conditions.requestTimeoutSeconds} seconds has failed`,
    ...(shop && sizes
      ? [`${wordsFor(shop.name)}: ${sizes.join(', ')}. This was its size when the run began`]
      : []),
    `The indexes are ${conditions.indexes}`,
  ]
    .map(sentence)
    .join(' ');
}

function headText(title: string, answer: Answer): string {
  const { address, newest, nights, notices, otherForms } = answer;
  const noticeTexts = notices.map(
    ({ text, nights: some }) =>
      sentence(text) + (some ? ` These nights are missing: ${listed(some)}.` : ''),
  );
  const span =
    nights.count === 1
      ? `Night of ${dateText(nights.newest)}`
      : `${nights.count} nights, from ${dateText(nights.from)} to ${dateText(nights.newest)}`;
  return `# ${title}

*${[...noticeTexts, `${span}.`, 'A comparison needs 7 nights.', `The next results are expected on ${dateText(nights.nextExpected)}.`].join(' ')}*

- **This answer:** \`${address}\`, as Markdown (\`${otherForms.markdown}\`), data (\`${otherForms.json}\`) or picture (\`${otherForms.picture}\`)
- **The newest:** \`${newest}\`${'page' in answer && answer.page !== undefined ? `\n- **The whole page of this night:** \`${answer.page}\`` : ''}`;
}

function footText(answer: Answer): string {
  const { meaning, notMeasured, documentation, howMeasured, resultsFile, licence } = answer;
  return `## What carries over to your app

${meaning.carriesOver.join(' ')}

**What doesn't:** ${meaning.doesNotCarryOver.join(' ')}

**Not measured:** ${notMeasured.map(({ what, reason }) => `${what} (${reason})`).join(', ')}.`.concat(`

## Sources

- **All results of the night of ${dateText(answer.nights.newest)}:** [${resultsFile}](https://github.com/prisma/benchmarks/blob/shop-nights/${resultsFile}). "Record" is the place of a measurement in its list \`measurements\`, counted from 0. Licence: ${licence}
- **How we measure:** [test conditions](${howMeasured})${documentation.length === 0 ? '' : `\n- **Documentation:** ${documentation.map(({ text, href }) => `[${text}](${href})`).join(', ')}`}`);
}

function codeText(code: readonly ShownCode[]): string {
  if (code.length === 0) return '';
  const commits = [...new Set(code.map(({ commit }) => commit))];
  const blocks = code.map((each) => {
    const { task, file, lines, text, missing, changedWithinTheseNights } = each;
    const what = `**${labelOf(each)}**${task === undefined ? '' : `, ${task}`} (\`${file}\`${lines ? `, lines ${lines[0]} to ${lines[1]}` : ''}${commits.length > 1 ? `, commit \`${each.commit}\`` : ''})`;
    const changed = changedWithinTheseNights
      ? ' This code changed within these nights. It is that of the newest.'
      : '';
    return text === undefined
      ? `${what}: not shown, because ${missing}.`
      : `${what}:${changed}\n\n\`\`\`ts\n${text}\n\`\`\``;
  });
  return `## The code that was measured

${commits.length === 1 ? `From commit \`${commits[0]}\`. ` : ''}Helpers that it calls stand in the same folder.

${blocks.join('\n\n')}`;
}

function keptText(kept: ViewAnswer['keptInMainWay']): string {
  if (!kept?.length) return '';
  return `## The requests that are left as in the main way

In the whole traffic with the option, these requests are sent without it. Alone, they were measured both ways, so this is what the option does to them.

${comparisonsText(
  kept.map(({ comparison }) => comparison),
  [],
  (each) => {
    const found = kept.find(({ comparison }) => comparison === each);
    return found ? `[${found.task}](${found.address})` : '';
  },
)}`;
}

const recordsText = (records: Readonly<Record<string, number>> | undefined) =>
  records === undefined
    ? 'not counted'
    : Object.entries(records)
        .map(([model, count]) => `${number(count)} ${model}`)
        .join(', ') || 'none';

function queriesText({ queries, sql, resultsFile }: ViewAnswer): string {
  if (queries.length === 0) return '';
  const sizes = queries.flatMap((each) => each.bySize.map((size) => ({ ...each, ...size })));
  const hasSizes = sizes.some(({ size }) => size !== undefined);
  const bySize = table(
    [
      ...['Tool', 'Way', ...(hasSizes ? ['Size', 'Share'] : []), 'Queries', 'Wait for each other'],
      ...['Records loaded', 'Records in the answer', 'Bytes', 'Record'],
    ],
    sizes.map((each) => [
      ...[toolText(each.tool), each.way.name],
      ...(hasSizes ? [each.size ?? '', `${each.shareOfRequestsPercent ?? 100}%`] : []),
      ...[number(each.queries), number(each.waitForEachOther)],
      ...[recordsText(each.recordsLoaded), recordsText(each.recordsInAnswer)],
      ...[number(each.bytes), recordText(each.source, resultsFile)],
    ]),
  );
  const averages = queries.map((each) => `${labelOf(each)}: ${number(each.average)}`).join('; ');
  const ids = sizes.map(
    (each) =>
      `- ${labelOf(each)}${each.size === undefined ? '' : `, ${each.size}`}: ${each.statements.join(', ')}`,
  );
  const sqlText = sql?.shown
    ? `**SQL:** somebody has read it. These are the texts by their ids, and then the order in which they were sent.\n\n${Object.entries(
        sql.texts ?? {},
      )
        .map(([id, text]) => `\`${id}\`:\n\n\`\`\`sql\n${text}\n\`\`\``)
        .join('\n\n')}`
    : `**SQL:** not shown, because it is ${sql?.reason}. These are the ids of the texts, in the order in which they were sent. The texts are in the results, at \`${sql?.source}\`.`;
  return `## The queries of one request

How many queries a tool sends, \`BEGIN\`, \`COMMIT\` and the login check included, and how many of them wait for the one before. An app may have to load more than its answer shows, such as the cart. On average: ${averages}.

${bySize}

${sqlText}${sql?.shown ? ` The results have them at \`${sql.source}\`.` : ''}

${ids.join('\n')}`;
}

function causesText({ causes, whatToWrite }: ViewAnswer): string {
  const better =
    whatToWrite &&
    `**What to write instead in Prisma:** ${whatToWrite.text} In the tables, this is "${whatToWrite.way}". ${whatToWrite.only} [Its own answer](${whatToWrite.page})`;
  const texts = causes.map((each) => {
    const gone = each.notSentAnyMore ?? [];
    const judged = `Judged on ${each.judgedOn} for ${each.judgedFor}, by the SQL of their main ways: ${each.judgedQueries.join(', ')}${gone.length > 0 ? `. Of it, Prisma does not send any more: ${gone.join(', ')}` : ''}`;
    return `**${each.difference}.** ${each.text} **Cause:** ${each.whose}. ${judged}. ${each.confirmed ? 'Confirmed: somebody has read the SQL.' : `**Not confirmed:** ${each.because}.`}`;
  });
  return `## Why the tools differ

${texts.length > 0 ? 'This is what a person concluded from the code, and not a result of these nights.\n\n' : ''}${[...(texts.length > 0 ? texts : ["The cause isn't known yet: nobody has looked into this task."]), ...(better ? [better] : [])].join('\n\n')}`;
}

function timeText({ timeParts, walNotes }: ViewAnswer): string {
  if (timeParts.length === 0) return '';
  const parts = table(
    ['Tool', 'Way', 'Whole', 'Distance', 'Database', 'App', 'Not explained'],
    timeParts.map((each) => [
      ...[toolText(each.tool), each.way.name, `${number(each.meanResponseTimeMs)} ms`],
      ...[each.distanceMs, each.databaseMs, each.appCpuMs, each.notExplainedMs].map(number),
    ]),
  );
  return `## Where the time goes, on average

These are means, because only they add up, so the whole differs from the median. Distance is the time on the way to the database and back, for the queries that wait for each other. App is the CPU time of the server that runs the app. With few requests per second, each takes more of it than with many, so a maximum cannot be worked out from it.

${parts}${walNotes?.notExplained ? `\n\n${walNotes.notExplained}` : ''}${timeParts.some(({ notExplainedMs }) => notExplainedMs < 0) ? '\n\nBelow zero means that the parts overlap by so much.' : ''}`;
}

const OTHER_LOADS = 'Each tool had another load here, so these times are not for comparing tools.';

function elsewhereText({
  calculated,
  atOtherConditions,
  walNotes,
  resultsFile,
}: ViewAnswer): string {
  const worked =
    calculated.length === 0
      ? []
      : [
          `- **Alone, ${calculated[0]?.roundTripMs} ms from the database:** calculated, not measured, and too rough to compare tools that are close to each other. ${calculated
            .map(
              ({ tool, responseTimeMs, from }) =>
                `About ${number(responseTimeMs)} ms with ${toolText(tool)} (${number(from.measuredMs)} ms, and ${from.moreForEachMs} ms more for each of the queries that wait for each other, on average ${number(from.queriesThatWaitForEachOther)})`,
            )
            .join('. ')}.`,
        ];
  const others = atOtherConditions.map(({ address, what, figure, figures, otherLoads }) => {
    const unit = figure === 'medianMs' ? ' ms' : ' per second';
    const all = figures.map(({ tool, way, state, median, atLeast, source }) => {
      const shown =
        median === undefined
          ? wordsFor(state)
          : `${atLeast ? 'at least ' : ''}${number(median)}${unit}`;
      const record = source === undefined ? '' : ` (record ${recordText(source, resultsFile)})`;
      return `${sideText(tool, way)} ${shown}${record}`;
    });
    const loads = otherLoads ? ` ${OTHER_LOADS}` : '';
    return `- **${capital(what)}:** ${wordsFor(figure)} ${all.join(', ')}.${loads} [This answer](${address})`;
  });
  const all = [...worked, ...others];
  const hasMaximum = atOtherConditions.some(({ figure }) => figure === 'requestsPerSecond');
  const note = hasMaximum && walNotes?.maximum ? `\n\nAbout the maximum: ${walNotes.maximum}` : '';
  return all.length === 0 ? '' : `## Under other conditions\n\n${all.join('\n')}${note}`;
}

function viewText(answer: ViewAnswer): string {
  const { task, view, conditions, figures, resultsFile, maximum } = answer;
  const runtime = conditions.runtime ?? '';
  const isWhole = task.sharesPercent !== undefined;
  const isOnlyRequest = view.startsWith('alone');
  const noteFor = (some: readonly ShownFigure[]) =>
    answer.walNotes?.maximum && some.some(({ requestsPerSecond }) => requestsPerSecond)
      ? [answer.walNotes.maximum]
      : [];
  const shares = task.sharesPercent
    ? ` The shares of the tasks: ${shareText(task.sharesPercent)}.`
    : '';
  return [
    headText(`${task.name} (${task.term}), ${view}, on ${runtime}`, answer),
    `${headline(answer, isWhole ? 'a request' : `"${task.name}"`, runtime, isOnlyRequest || isWhole)} ${verdictSentence(answer)}`.trimEnd(),
    figuresTable(figures, resultsFile),
    notesOnFigures(figures),
    ...noteFor(figures),
    `**The task** (version ${task.version} of its definition)**:** ${task.description}${shares}`,
    conditionsText(conditions),
    `## Comparisons\n\n${comparisonsText(answer.comparisons, answer.withoutComparison)}`,
    ...(maximum
      ? [
          `## The maximum of these ways, alone\n\nWith as many requests as possible. [The maximum of all ways](${maximum.address})\n\n${figuresTable(maximum.figures, resultsFile)}\n\n${[notesOnFigures(maximum.figures), ...noteFor(maximum.figures)].join('\n\n')}\n\n${comparisonsText(maximum.comparisons, maximum.withoutComparison)}`,
        ]
      : []),
    keptText(answer.keptInMainWay),
    ...(isWhole ? [] : [causesText(answer)]),
    timeText(answer),
    elsewhereText(answer),
    codeText(answer.code),
    queriesText(answer),
    footText(answer),
  ]
    .filter(Boolean)
    .join('\n\n');
}

const distanceColumn: Column = {
  title: 'Distance',
  cell: (each) => ('roundTripMs' in each ? `${each.roundTripMs} ms` : undefined),
};

const MAIN_WAYS = 'Compared are only the main ways.';

function frontText(answer: FrontPage): string {
  const { requests, maximum, maximumComparisons, conditions, resultsFile } = answer;
  const nameOf = new Map(
    requests.flatMap((each) => each.comparisons.map((one) => [one, each.name] as const)),
  );
  const distanceOf = (each: Comparison) =>
    'roundTripMs' in each ? `whole traffic, ${each.roundTripMs} ms from the database` : '';
  const [first] = requests;
  return [
    headText('How fast Prisma 8 is: an online shop on Prisma 8, Prisma 7 and pg', answer),
    `We built an online shop three times, on both versions of Prisma and on SQL through \`pg\`, and measure every night how long its requests take and how many one server answers.`,
    conditionsText(conditions),
    `## Each request alone, ${first && 'perSecond' in first.load ? first.load.perSecond : ''} per second, ${first?.roundTripMs} ms from the database`,
    ...requests.map(
      ({ task, name, shareOfTrafficPercent, address, figures }) =>
        `### ${name}\n\nIn the results, this is "${task}". It is ${shareOfTrafficPercent}% of the traffic. [With code, queries and cause](${address})\n\n${figuresTable(figures, resultsFile, [runtimeColumn])}`,
    ),
    notesOnFigures(requests.flatMap(({ figures }) => figures)),
    '### Prisma 8 beside Prisma 7',
    `${MAIN_WAYS} The tables above also have the 95th percentile and the CPU time, in which the order can be another one.`,
    comparisonsText([...nameOf.keys()], [], (each) => nameOf.get(each) ?? ''),
    '## The whole traffic: the most that one server answers',
    figuresTable(maximum, resultsFile, [distanceColumn, runtimeColumn]),
    notesOnFigures(maximum),
    '### Prisma 8 beside Prisma 7, whole traffic',
    `${MAIN_WAYS} With the faster options in the table above, the order can be another one.`,
    comparisonsText(maximumComparisons, [], distanceOf),
    keptText(answer.keptInMainWay),
    footText(answer),
  ]
    .filter(Boolean)
    .join('\n\n');
}

function underLoadText(answer: UnderLoad): string {
  const { task, conditions, loads, resultsFile, keptInMainWay, code } = answer;
  return [
    headText(`${task.name} (${task.term}): response time and maximum throughput`, answer),
    `**The task** (version ${task.version} of its definition)**:** ${task.description} The shares of the tasks: ${shareText(task.sharesPercent ?? {})}.`,
    conditionsText(conditions),
    ...loads.map(({ view, what, addresses, roundTripMs, load, figures, ...part }) =>
      [
        `## ${capital(what)}`,
        `The view \`${view}\`, ${roundTripMs} ms from the database, ${'atOnce' in load ? `with ${load.atOnce} requests always under way` : 'shareOfMaximum' in load ? `at ${load.shareOfMaximum * 100}% of each tool's own maximum` : `with ${load.perSecond} requests per second`}. Each answer with its code: ${addresses.map((each) => `[${each}](${each})`).join(', ')}`,
        figuresTable(figures, resultsFile, [runtimeColumn]),
        notesOnFigures(figures),
        comparisonsText(part.comparisons, part.withoutComparison),
      ].join('\n\n'),
    ),
    keptText(keptInMainWay),
    codeText(code),
    footText(answer),
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function markdownOf(answer: Answer): string {
  const text =
    answer.kind === 'view'
      ? viewText(answer)
      : answer.kind === 'front page'
        ? frontText(answer)
        : underLoadText(answer);
  return `${text}\n`;
}
