/**
 * Makes one answer from the nights: one task under one set of conditions, with all tools and ways, or a page that puts
 * several together. It holds no text from outside: no error, and no SQL that nobody has read. Every verdict comes from
 * verdicts.ts.
 */
import { quantile } from '../../report.ts';
import { quantileOf, sizeOf } from '../counts.ts';
import {
  type Measurement,
  plainTextOf,
  type Run,
  sqlIdOf,
  type Task,
  TOOLS,
  WAYS,
  type Way,
} from '../results.ts';
import { countedFor, loadedRecordsOf, partsOf } from '../tables.ts';
import {
  ANSWERS_FOR_P95,
  type Figure,
  type Finder,
  flatteredBy,
  isAtLeast,
  isReleased,
  type Kind,
  lastNightsOf,
  lastNightsOfMemory,
  lastTwoWeeks,
  lastVerdictBefore,
  limitedByOf,
  medianOf,
  NIGHTS_NEEDED,
  type Night,
  newestValidOf,
  nightCountsOf,
  nightsHeld,
  type Seen,
  spreadOf,
  stateOf,
  type Verdict,
  verdictOn,
} from '../verdicts.ts';
import { isWritingShopRequest, noteOnMaximum, noteOnNotExplained } from '../wal-notes.ts';
import { cutCode } from './code.ts';
import type {
  Answer,
  Comparison,
  Foot,
  FrontPage,
  Head,
  Part,
  ShownCode,
  ShownConditions,
  ShownFigure,
  ShownWay,
  Tool,
  UnderLoad,
  ViewAnswer,
} from './form.ts';
import type { Sources } from './sources.ts';
import {
  type Address,
  ALONE,
  ALONE_MAXIMUM,
  ALONE_YOUNG,
  addressOfPage,
  isMaximum,
  isOfView,
  nameOfWay,
  newestAddressOf,
  RUNTIMES,
  type Runtime,
  TRAFFIC,
  TRAFFIC_MAXIMUM,
  TRAFFIC_MAXIMUM_5MS,
  textOfAddress,
  type View,
  viewsOf,
  WHOLE_TRAFFIC,
  wayViewOf,
} from './views.ts';
import {
  CAUSES,
  MACHINE,
  MEANING,
  NOT_MEASURED,
  TASK_TEXTS,
  TRIAL,
  WHAT_TO_WRITE,
} from './written.ts';

/** A new field doesn't raise it, and a changed meaning does. */
const FORM = 1;

/** One version line of a tool, such as the releases of Prisma 8, in one way. */
interface Subject {
  readonly name: Measurement['tool']['name'];
  readonly released: boolean;
  readonly option?: NonNullable<Way['option']>;
}

interface Place {
  readonly task: Task;
  readonly view: View;
  readonly runtime: Runtime;
  /** The view whose address shows this, if this one has none. */
  readonly shownIn?: View;
}

const ORDER = [...TOOLS].reverse();
const placeOf = ({ name, released, option }: Subject) =>
  (released ? 0 : 1000) +
  ORDER.indexOf(name) * 100 +
  (option === undefined ? 0 : 1 + WAYS.indexOf(option));

const round = (digits: number) => (value: number) => Number(value.toFixed(digits));
const toMs = round(1);
const toCpuMs = round(2);
const toWhole = round(0);
const toRatio = round(3);

const sum = (numbers: readonly number[]) => numbers.reduce((all, each) => all + each, 0);
const averageOf = (numbers: readonly number[]) => sum(numbers) / numbers.length;

const medianTime: Figure = {
  better: 'lower',
  of: ({ figures }) =>
    figures?.responseTimes?.length ? quantileOf(figures.responseTimes, 0.5) : undefined,
};
const p95: Figure = {
  better: 'lower',
  of: ({ figures }) =>
    figures?.responseTimes && sizeOf(figures.responseTimes) >= ANSWERS_FOR_P95
      ? quantileOf(figures.responseTimes, 0.95)
      : undefined,
};
const cpuTime: Figure = { better: 'lower', of: ({ figures }) => figures?.cpuMsPerRequest };
const throughput: Figure = { better: 'higher', of: ({ figures }) => figures?.perSecond };
const memory: Figure = { better: 'lower', of: ({ figures }) => figures?.highestMemoryMb };
const pausesPerMinute: Figure = {
  better: 'lower',
  of: ({ figures, seconds }) => figures?.pauses && (figures.pauses.each.length * 60) / seconds,
};
const pauseLength: Figure = {
  better: 'lower',
  of: ({ figures }) =>
    figures?.pauses?.each.length
      ? quantile(
          figures.pauses.each.map(({ lengthMs }) => lengthMs),
          0.5,
        )
      : undefined,
};
const sent: Figure = {
  better: 'higher',
  of: ({ load }) => ('perSecond' in load ? load.perSecond : undefined),
};

/** What decides a comparison, and how many digits its medians get. */
const COMPARED: Record<
  Kind,
  { readonly figure: Figure; readonly digits: (value: number) => number }
> = {
  responseTime: { figure: medianTime, digits: toMs },
  responseTimeUnderLoad: { figure: medianTime, digits: toMs },
  cpuTime: { figure: cpuTime, digits: toCpuMs },
  cpuTimeWholeTrafficMaximum: { figure: cpuTime, digits: toCpuMs },
  maximumWholeTraffic: { figure: throughput, digits: toWhole },
  maximumAlone: { figure: throughput, digits: toWhole },
};

const DAY_MS = 86_400_000;
const dayAfter = (date: string, days = 1) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

const RESULTS = 'results/';

const waysOfWholeTraffic = (view: View) => view.step.startsWith('whole');
const sharesIn = ({ task }: Measurement) =>
  Object.entries(task.shares ?? {}) as [task: Task, percent: number][];

/** For the whole traffic itself, it goes without saying where it was measured. */
const viewText = (
  { name, perSecond, shareOfMaximum, roundTripMs, shop, option }: View,
  isWhole = false,
): string =>
  [
    ...(isWhole ? [] : [name.startsWith('traffic') ? 'within the whole traffic' : 'alone']),
    shareOfMaximum !== undefined
      ? `at ${shareOfMaximum * 100}% of each tool's maximum`
      : perSecond !== undefined
        ? `at ${perSecond} requests per second`
        : "at each tool's maximum",
    `${roundTripMs} ms from the database`,
    ...(shop === 'young' ? ['in the young shop'] : []),
    ...(option === undefined ? [] : [`"${nameOfWay(option)}" beside the main way`]),
  ].join(', ');

/** Works out answers for one night. `nights` can have later ones, which don't count. */
export class Answers {
  readonly #nights: readonly Night[];
  readonly #date: string;
  readonly #sources: Sources;
  /** Each tool is looked for many times in the same night. */
  readonly #finders = new Map<string, Finder>();
  readonly #ids = new Map<Run, Map<string, string>>();

  constructor(nights: readonly Night[], date: string, sources: Sources) {
    this.#nights = nights.filter((night) => night.date <= date);
    this.#date = date;
    this.#sources = sources;
    if (!this.#nights.some((night) => night.date === date)) {
      throw new Error(`There are no results of a night that began on ${date}.`);
    }
  }

  answer(address: Address): Answer {
    if (address.page === 'front') return this.#frontPage();
    return address.page === 'under load' ? this.#underLoad() : this.#view(address);
  }

  /** The unreleased builds that an answer for this night may name. */
  static commitsOfBuilds(nights: readonly Night[], date: string): string[] {
    const commits = lastTwoWeeks(nights, date).flatMap(({ run }) =>
      run.measurements.flatMap(({ tool }) =>
        isReleased(tool) || tool.commit === undefined ? [] : [tool.commit],
      ),
    );
    return [...new Set(commits)];
  }

  #finder({ task, view, runtime }: Place, { name, released, option }: Subject): Finder {
    const key = JSON.stringify([task, view.name, runtime, name, released, option]);
    const known = this.#finders.get(key);
    if (known) return known;
    const found = new Map<Run, Measurement | undefined>();
    const finder: Finder = (run) => {
      if (!found.has(run)) {
        found.set(
          run,
          run.measurements.find(
            (each) =>
              each.tool.name === name &&
              isReleased(each.tool) === released &&
              each.way.option === option &&
              isOfView(view, task, runtime, each),
          ),
        );
      }
      return found.get(run);
    };
    this.#finders.set(key, finder);
    return finder;
  }

  #seen(place: Place, subject: Subject): Seen[] {
    return lastNightsOf(this.#nights, this.#date, this.#finder(place, subject));
  }

  /** All that was measured here, or should have been. What is left out on purpose comes apart. */
  #subjects(place: Place): { shown: Subject[]; leftOut: Subject[] } {
    const { task, view, runtime } = place;
    const all = new Map<string, Subject>();
    for (const { run } of lastTwoWeeks(this.#nights, this.#date)) {
      for (const each of run.measurements) {
        const { tool, way } = each;
        if (!isOfView(view, task, runtime, each)) continue;
        const subject = {
          ...{ name: tool.name, released: isReleased(tool) },
          ...(way.option !== undefined && { option: way.option }),
        };
        all.set(JSON.stringify(subject), subject);
      }
    }
    const inOrder = [...all.values()]
      .filter((subject) => this.#seen(place, subject).some(({ measurement }) => measurement))
      .sort((a, b) => placeOf(a) - placeOf(b));
    const isLeftOut = (subject: Subject) =>
      this.#seen(place, subject).every(({ reason }) => reason === 'left out on purpose');
    const { option } = view;
    const isAskedFor = (subject: Subject) =>
      option === undefined ||
      subject.option === option ||
      (subject.option === undefined &&
        inOrder.some(
          (one) =>
            one.option === option &&
            one.name === subject.name &&
            one.released === subject.released &&
            !isLeftOut(one),
        ));
    const asked = inOrder.filter(isAskedFor);
    return {
      shown: asked.filter((each) => !isLeftOut(each)),
      leftOut: asked.filter(isLeftOut),
    };
  }

  #toolOf(seen: readonly Seen[]): Tool {
    const tools = seen.flatMap(({ measurement }) => (measurement ? [measurement.tool] : []));
    const tool = tools.find(({ version }) => version !== 'unknown') ?? tools[0];
    if (tool === undefined) throw new Error('A tool without any measurement has no place here.');
    const { name, version, commit } = tool;
    const released = isReleased(tool);
    const isCommit = commit !== undefined && commit !== 'unknown';
    const builtOn = isCommit ? this.#sources.builtOn.get(commit) : undefined;
    const versions = [...new Set(tools.map((each) => each.version))];
    return {
      ...{ name, version, released },
      ...(!released && builtOn !== undefined && { builtOn }),
      ...(!released && isCommit && { commit }),
      ...(versions.length > 1 && { versions }),
    };
  }

  #wayOf(seen: readonly Seen[]): ShownWay {
    const way = seen.find(({ measurement }) => measurement)?.measurement?.way;
    if (way === undefined) throw new Error('A way without any measurement has no place here.');
    return {
      ...{ name: nameOfWay(way.option), role: way.role },
      ...(way.mainWayFor?.length && { mainWayFor: way.mainWayFor }),
    };
  }

  /** The newest night with figures, or else the newest with a record. */
  #newestOf(seen: readonly Seen[]): { night: Night; measurement: Measurement } | undefined {
    const each =
      seen.find(({ countsAs }) => countsAs === 'measured') ??
      seen.find(({ measurement }) => measurement);
    return each?.measurement && { night: each.night, measurement: each.measurement };
  }

  #sourceOf({ file, run }: Night, measurement: Measurement): string {
    return `${RESULTS}${file}#/measurements/${run.measurements.indexOf(measurement)}`;
  }

  #spread(seen: readonly Seen[], figure: Figure, digits: (value: number) => number) {
    const spread = spreadOf(seen, figure);
    return (
      spread && {
        median: digits(spread.median),
        lowestNight: digits(spread.lowestNight),
        highestNight: digits(spread.highestNight),
      }
    );
  }

  /** By the shares of the sizes, and of the tasks in the whole traffic. */
  #averageQueries(seen: readonly Seen[]): number | undefined {
    for (const { night, measurement } of seen) {
      if (!measurement) continue;
      const all = night.run.measurements;
      if (measurement.task.shares === undefined) {
        const average = this.#averageOf(countedFor(measurement, all), 'queries');
        if (average !== undefined) return toCpuMs(average);
        continue;
      }
      const { option: _, ...mainWay } = measurement.way;
      const parts = sharesIn(measurement).map(([name, share]) => {
        const isMain = measurement.way.mainWayFor?.includes(name);
        const same = {
          ...{ ...measurement, task: { ...measurement.task, name } },
          way: isMain ? mainWay : measurement.way,
        };
        const average = this.#averageOf(countedFor(same, all), 'queries');
        return average === undefined ? Number.NaN : (average * share) / 100;
      });
      if (parts.every((each) => !Number.isNaN(each))) return toCpuMs(sum(parts));
    }
    return undefined;
  }

  #averageOf(counted: readonly Measurement[], what: 'queries' | 'chain'): number | undefined {
    const parts = counted.map(({ figures, conditions }) => {
      const queries = figures?.queries;
      const number = what === 'queries' ? queries?.statements.length : queries?.longestChain;
      return ((number ?? Number.NaN) * (conditions.taskSize?.share ?? 100)) / 100;
    });
    const average = sum(parts);
    return parts.length === 0 || Number.isNaN(average) ? undefined : average;
  }

  #figure(place: Place, subject: Subject): ShownFigure {
    const { view } = place;
    const seen = this.#seen(place, subject);
    const state = stateOf(seen);
    const newest = this.#newestOf(seen);
    const isAtShare = view.shareOfMaximum !== undefined;
    const isWhole = place.task === WHOLE_TRAFFIC;
    const ofTraffic = isWhole ? seen : this.#seen({ ...place, task: WHOLE_TRAFFIC }, subject);
    const newestValid = newestValidOf(seen);
    const about = {
      ...{ tool: this.#toolOf(seen), way: this.#wayOf(seen), state },
      nights: {
        ...nightCountsOf(seen),
        ...(isAtShare && { held: nightsHeld(ofTraffic) }),
        ...(newestValid !== undefined && newestValid < this.#date && { newest: newestValid }),
      },
    };
    const source = newest && { source: this.#sourceOf(newest.night, newest.measurement) };
    if (state !== 'measured') return { ...about, ...source };

    const time = this.#spread(seen, medianTime, toMs);
    // At this load, a disturbance of the machine is enough for a high one.
    const high = isAtShare ? undefined : this.#spread(seen, p95, toMs);
    const nightsWith = (figure: Figure) =>
      seen.filter(
        ({ countsAs, measurement }) =>
          countsAs === 'measured' && measurement && figure.of(measurement) !== undefined,
      ).length;
    const nightsOfP95 = nightsWith(p95);
    const cpu = this.#spread(seen, cpuTime, toCpuMs);
    const perSecond =
      isMaximum(view) && (isWhole || !waysOfWholeTraffic(view))
        ? this.#spread(seen, throughput, toWhole)
        : undefined;
    const limitedBy = limitedByOf(seen);
    const perMinute = this.#spread(seen, pausesPerMinute, toMs);
    const length = this.#spread(seen, pauseLength, toWhole);
    const isMemoryOfThisStep = isWhole && view.name === TRAFFIC_MAXIMUM.name;
    const ofMemory = isMemoryOfThisStep
      ? lastNightsOfMemory(this.#nights, this.#date, this.#finder(place, subject))
      : [];
    const highestMemoryMb = this.#spread(ofMemory, memory, toWhole);
    const nightsOfMemory = nightCountsOf(ofMemory);
    const hasOtherNights =
      JSON.stringify(nightsOfMemory) !== JSON.stringify(nightCountsOf(seen)) && nightsOfMemory;
    const sentPerSecond = isAtShare ? this.#spread(seen, sent, toWhole) : undefined;
    const isWithinMaximum = !isWhole && isMaximum(view) && waysOfWholeTraffic(view);
    const trafficPerSecond = isWithinMaximum
      ? this.#spread(ofTraffic, throughput, toWhole)
      : undefined;
    const failed = seen.flatMap(({ measurement, countsAs }) => {
      const some = countsAs === 'measured' ? measurement?.figures?.failedRequests : undefined;
      return some ? [(100 * some.failed) / some.sent] : [];
    });
    const averageQueries = this.#averageQueries(seen);
    return {
      ...about,
      ...(sentPerSecond && { sentPerSecond }),
      ...(trafficPerSecond && { trafficPerSecond }),
      ...(perSecond && {
        ...{ requestsPerSecond: perSecond, limitedBy, atLeast: isAtLeast(limitedBy) },
      }),
      ...(time && {
        responseTimeMs: {
          ...time,
          ...(high && {
            p95: {
              ...high,
              ...(nightsOfP95 < nightsWith(medianTime) && { nights: nightsOfP95 }),
            },
          }),
        },
      }),
      ...(cpu && { cpuMs: cpu }),
      ...(perMinute && {
        pauses: { perMinute, ...(length && { medianLengthMs: length }) },
      }),
      ...(highestMemoryMb && {
        highestMemoryMb: { ...highestMemoryMb, ...(hasOtherNights && { nights: hasOtherNights }) },
      }),
      ...(failed.length > 0 && {
        failedRequestsPercent: {
          ...{ highestNight: toRatio(Math.max(...failed)), nights: failed.length },
        },
      }),
      ...(averageQueries !== undefined && { averageQueries }),
      ...source,
    };
  }

  #comparison(place: Place, of: Subject, other: Subject, kind: Kind): Comparison {
    const { figure, digits } = COMPARED[kind];
    const sides = { of: this.#finder(place, of), with: this.#finder(place, other) };
    const verdict = verdictOn(this.#nights, this.#date, sides, kind, figure);
    const last =
      verdict.result !== 'no verdict on this kind of figure' &&
      // It stands until there is a new one, also if the new version has failed on most of its first nights.
      (verdict.nights < NIGHTS_NEEDED || verdict.result === 'too few nights')
        ? lastVerdictBefore(this.#nights, this.#date, sides, kind, figure)
        : undefined;
    const shown = (value: number | undefined) => (value === undefined ? null : digits(value));
    const own = { of: this.#seen(place, of), with: this.#seen(place, other) };
    const medians = { of: shown(verdict.medians.of), with: shown(verdict.medians.with) };
    const ownMedians = {
      of: shown(medianOf(own.of, figure)),
      with: shown(medianOf(own.with, figure)),
    };
    const directionOf = ({ result, better }: Verdict) =>
      result !== 'clear difference' ? null : better === 'of' ? 'better' : 'worse';
    const tools = { of: this.#toolOf(own.of), with: this.#toolOf(own.with) };
    const isSameTool = of.name === other.name;
    const wayNames = { of: nameOfWay(of.option), with: nameOfWay(other.option) };
    const isOfMaxima = kind === 'maximumWholeTraffic' || kind === 'maximumAlone';
    const limitedBy = {
      of: limitedByOf(verdict.seen.of),
      with: limitedByOf(verdict.seen.with),
    };
    const flattered = verdict.nights > 0 ? flatteredBy(limitedBy.of, limitedBy.with) : undefined;
    const { because } = verdict;
    const versionsIn = ({ seen }: Verdict) =>
      (['of', 'with'] as const).map(
        (side) =>
          seen[side].find(({ measurement }) => measurement)?.measurement?.tool.version ?? '',
      ) as [string, string];
    return {
      ...tools,
      ...((of.option !== undefined || other.option !== undefined) && {
        ...{ ofWay: wayNames.of, withWay: wayNames.with },
      }),
      ...{ figure: kind, medians },
      ...((medians.of !== ownMedians.of || medians.with !== ownMedians.with) && { ownMedians }),
      ...{ result: verdict.result, direction: directionOf(verdict) },
      ratio: verdict.ratio === undefined ? null : toRatio(verdict.ratio),
      ...(verdict.lowestRatio !== undefined && { lowestRatio: toRatio(verdict.lowestRatio) }),
      ...(verdict.highestRatio !== undefined && { highestRatio: toRatio(verdict.highestRatio) }),
      nights: { valid: verdict.nights, needed: NIGHTS_NEEDED },
      ...(verdict.limit && { limit: verdict.limit }),
      ...(isOfMaxima && verdict.nights > 0 && { limitedBy }),
      ...(isOfMaxima &&
        flattered && {
          errs:
            flattered === 'either'
              ? 'either way'
              : `for ${isSameTool ? wayNames[flattered] : tools[flattered].name}`,
        }),
      ...(because && {
        because: {
          tool: tools[because.side].name,
          ...(isSameTool && { way: wayNames[because.side] }),
          ...{ state: because.state, nights: because.nights },
        },
      }),
      lastVerdict:
        last?.verdict.ratio === undefined
          ? null
          : {
              ...{ result: last.verdict.result, direction: directionOf(last.verdict) },
              ratio: toRatio(last.verdict.ratio),
              versions: versionsIn(last.verdict),
              night: last.date,
              address: textOfAddress({
                ...{ page: 'view', task: place.task, runtime: place.runtime },
                ...{ view: place.shownIn ?? place.view, night: last.date },
              }),
            },
    };
  }

  /** Each of the two Prisma versions beside the tools before it, and each other way beside the main one. */
  #pairs(subjects: readonly Subject[]): [Subject, Subject][] {
    const released = subjects.filter((each) => each.released);
    const mains = released.filter(({ option }) => option === undefined);
    const ways = released.flatMap((each): [Subject, Subject][] => {
      const main = mains.find(({ name }) => name === each.name);
      return each.option !== undefined && main ? [[each, main]] : [];
    });
    const tools = mains.flatMap((each, i) =>
      mains.slice(i + 1).map((other): [Subject, Subject] => [each, other]),
    );
    return [...tools, ...ways];
  }

  #part(place: Place): Part {
    const { view, task } = place;
    const { shown } = this.#subjects(place);
    const figures = shown.map((subject) => this.#figure(place, subject));
    const isWhole = task === WHOLE_TRAFFIC;
    const inTraffic = waysOfWholeTraffic(view);
    const kinds: Kind[] = [];
    if (isMaximum(view)) {
      if (isWhole) kinds.push('maximumWholeTraffic');
      else if (!inTraffic) kinds.push('maximumAlone');
    } else if (view.shareOfMaximum === undefined) {
      kinds.push(inTraffic ? 'responseTimeUnderLoad' : 'responseTime');
    }
    if ((isWhole || !inTraffic) && view.shareOfMaximum === undefined) {
      kinds.push(isWhole && isMaximum(view) ? 'cpuTimeWholeTrafficMaximum' : 'cpuTime');
    }
    const dev = figures.filter(({ tool }) => !tool.released);
    const none = 'no verdict on this kind of figure';
    const has = (wanted: (each: ShownFigure) => unknown) => figures.some((each) => wanted(each));
    const withoutComparison = [
      ...[...new Map(dev.map(({ tool }) => [tool.version, tool])).values()].map((tool) => ({
        ...{ tool, reason: 'no verdict on an unreleased build' },
      })),
      ...(has((each) => each.responseTimeMs?.p95) ? [{ figure: 'p95', reason: none }] : []),
      ...(isMaximum(view) || view.shareOfMaximum !== undefined
        ? [
            {
              figure: 'response time',
              reason: 'each tool had another load in this step',
            },
          ]
        : []),
      ...(has(({ pauses }) => pauses) ? [{ figure: 'pauses', reason: none }] : []),
      ...(has((each) => each.highestMemoryMb) ? [{ figure: 'highest memory', reason: none }] : []),
    ];
    const comparisons = kinds.flatMap((kind) =>
      this.#pairs(shown).map(([of, other]) => this.#comparison(place, of, other, kind)),
    );
    return { figures, comparisons, withoutComparison };
  }

  #head(address: Address, places: readonly Place[]): Head {
    const dated = { ...address, night: this.#date };
    const text = textOfAddress(dated);
    const used = new Set(
      places.flatMap((place) =>
        this.#subjects(place).shown.flatMap((subject) =>
          this.#seen(place, subject).map(({ night }) => night.date),
        ),
      ),
    );
    used.add(this.#date);
    const from = [...used].sort()[0] ?? this.#date;
    const days = (Date.parse(this.#date) - Date.parse(from)) / DAY_MS;
    const there = new Set(this.#nights.map(({ date }) => date));
    const older = this.#olderFigures(places);
    const absent = Array.from({ length: days }, (_, i) => dayAfter(from, i)).filter(
      (day) => !there.has(day),
    );
    return {
      ...{ form: FORM, address: text, newest: newestAddressOf(address) },
      ...(address.page === 'view' && { page: addressOfPage(address.task, this.#date) }),
      otherForms: { markdown: `${text}.md`, json: `${text}.json`, picture: `${text}.png` },
      nights: {
        ...{ newest: this.#date, from, count: used.size },
        nextExpected: dayAfter(this.#date),
      },
      notices: [
        ...(TRIAL === undefined ? [] : [{ kind: 'trial' as const, text: TRIAL }]),
        ...(older === undefined ? [] : [{ kind: 'older figures' as const, text: older }]),
        ...(absent.length === 0
          ? []
          : [
              {
                kind: 'nights missing' as const,
                text: 'There are no results of some nights.',
                nights: absent,
              },
            ]),
      ],
    };
  }

  /** So that nobody takes figures of older nights for those of this one. */
  #olderFigures(places: readonly Place[]): string | undefined {
    const validOf = places.flatMap((place) =>
      this.#subjects(place).shown.map((subject) =>
        this.#seen(place, subject).flatMap(({ countsAs, night }) =>
          countsAs === 'skipped' ? [] : [night.date],
        ),
      ),
    );
    const some = validOf.filter(([newest]) => newest !== undefined);
    const old = some.filter(([newest = '']) => newest < this.#date);
    if (old.length === 0) return undefined;
    if (old.length < some.length) {
      return 'The newest nights say nothing about some tools, so their figures come from older nights only. Where the valid nights stand, the newest of them is named.';
    }
    const dates = old.flat().sort();
    return `The newest nights gave no figures. All figures here come from older ones, from ${dates[0]} to ${dates.at(-1)}.`;
  }

  #newestFile(): string {
    return `${RESULTS}${this.#nights.find(({ date }) => date === this.#date)?.file}`;
  }

  #conditions(places: readonly Place[]): ShownConditions {
    const all = places.flatMap((place) =>
      this.#subjects(place).shown.flatMap((subject) =>
        this.#seen(place, subject).flatMap(({ night, measurement }) =>
          measurement ? [{ date: night.date, place, measurement }] : [],
        ),
      ),
    );
    const newest = all.reduce((a, b) => (b.date > a.date ? b : a), all[0] as (typeof all)[number]);
    if (newest === undefined) throw new Error('There are no results under these conditions.');
    const { taskSize: _, ...conditions } = newest.measurement.conditions;
    const ofNewest = all.filter(({ date }) => date === newest.date);
    const versionsOf = (some: typeof all) =>
      new Set(some.flatMap(({ measurement: { conditions: c } }) => [c.runtime, c.database]));
    const now = versionsOf(ofNewest);
    const others = [...versionsOf(all)].filter((each) => !now.has(each));
    const runtimes = [...new Set(ofNewest.map((each) => each.measurement.conditions.runtime))];
    const also = others.length > 0 && { alsoMeasuredWith: others };
    if (places.length > 1) {
      const { runtime: __, roundTripMs: ___, ...same } = conditions;
      return { ...same, runtimes, ...also, machine: MACHINE };
    }
    const { load } = newest.measurement;
    const shownLoad =
      'shareOfMaximum' in load ? { shareOfMaximum: load.shareOfMaximum } : { ...load };
    return { ...conditions, ...also, load: shownLoad, machine: MACHINE };
  }

  #code(place: Place, tasks: readonly Task[]): ShownCode[] {
    const shown = new Map<string, ShownCode>();
    for (const subject of this.#subjects(place).shown.filter((each) => each.released)) {
      const seen = this.#seen(place, subject);
      const newest = this.#newestOf(seen);
      if (!newest) continue;
      const { way } = newest.measurement;
      const { option: _, ...mainWay } = way;
      const cutIn = ({ run }: Night, task: Task, from: Way) => {
        const source = this.#sources.fileAt(run.benchmarkCommit, from.code);
        const cut = source === undefined ? undefined : cutCode(source, task, from);
        return { isOurs: source !== undefined, cut };
      };
      for (const task of tasks) {
        const from = way.mainWayFor?.includes(task) ? mainWay : way;
        const { isOurs, cut } = cutIn(newest.night, task, from);
        const isOther = seen.some(({ night, measurement }) => {
          const before = measurement && cutIn(night, task, from).cut;
          return before && cut && before.text !== cut.text;
        });
        const each: ShownCode = {
          ...{ tool: this.#toolOf(seen), way: this.#wayOf(seen) },
          ...(tasks.length > 1 && { task }),
          ...{ file: way.code, commit: newest.night.run.benchmarkCommit },
          ...(cut
            ? { lines: cut.lines, text: cut.text }
            : {
                missing: isOurs
                  ? 'this call was not found in its file'
                  : 'its commit is not in the history of our repository',
              }),
          ...(isOther && { changedWithinTheseNights: true as const }),
        };
        // A file that changes how all calls are sent is the same for each task.
        const isWholeFile = cut?.lines[0] === 1;
        shown.set(
          JSON.stringify([subject, isWholeFile ? '' : task]),
          isWholeFile ? { ...each, task } : each,
        );
      }
    }
    return [...shown.values()].map((each) => {
      if (tasks.length === 1 || each.lines?.[0] !== 1) return each;
      const { task: _, ...forAll } = each;
      return forAll;
    });
  }

  /** Worked out from the text. Otherwise, a false id in a file could show SQL that somebody has read, and that nobody sent. */
  #idIn(run: Run, id: string): string {
    const known = this.#ids.get(run) ?? new Map<string, string>();
    this.#ids.set(run, known);
    const text = run.sqlTexts?.[id];
    const found =
      known.get(id) ?? (text === undefined ? 'its text is missing' : sqlIdOf(plainTextOf(text)));
    known.set(id, found);
    return found;
  }

  #queries(place: Place): ViewAnswer['queries'] {
    return this.#subjects(place).shown.flatMap((subject) => {
      const seen = this.#seen(place, subject);
      for (const { night, measurement } of seen) {
        if (!measurement) continue;
        const counted = countedFor(measurement, night.run.measurements);
        const average = this.#averageOf(counted, 'queries');
        if (average === undefined) continue;
        const bySize = counted.flatMap((each) => {
          const queries = each.figures?.queries;
          if (!queries) return [];
          const { statements, longestChain, recordsInAnswer } = queries;
          const size = each.conditions.taskSize;
          return [
            {
              ...(size && { size: size.name, shareOfRequestsPercent: size.share ?? 0 }),
              ...{ queries: statements.length, waitForEachOther: longestChain },
              ...(recordsInAnswer && {
                ...{ recordsLoaded: loadedRecordsOf(statements), recordsInAnswer },
              }),
              bytes: sum(statements.map(({ bytesReturned }) => bytesReturned)),
              statements: statements.map(({ id }) => this.#idIn(night.run, id)),
              source: this.#sourceOf(night, each),
            },
          ];
        });
        return [
          { tool: this.#toolOf(seen), way: this.#wayOf(seen), average: toCpuMs(average), bySize },
        ];
      }
      return [];
    });
  }

  /** Means, because only these add up. */
  #timeParts(place: Place): ViewAnswer['timeParts'] {
    return this.#subjects(place).shown.flatMap((subject) => {
      const seen = this.#seen(place, subject);
      if (stateOf(seen) !== 'measured') return [];
      const parts = seen.flatMap(({ night, measurement }) => {
        const found =
          measurement && partsOf(measurement, countedFor(measurement, night.run.measurements));
        return found ? [found] : [];
      });
      if (parts.length === 0) return [];
      const mean = (part: 'all' | 'distance' | 'database' | 'app' | 'rest') =>
        toCpuMs(averageOf(parts.map((each) => each[part])));
      return [
        {
          ...{ tool: this.#toolOf(seen), way: this.#wayOf(seen) },
          ...{ meanResponseTimeMs: mean('all'), distanceMs: mean('distance') },
          ...{ databaseMs: mean('database'), appCpuMs: mean('app'), notExplainedMs: mean('rest') },
        },
      ];
    });
  }

  #calculated(place: Place): ViewAnswer['calculated'] {
    if (place.view.name !== ALONE.name) return [];
    const roundTripMs = TRAFFIC_MAXIMUM_5MS.roundTripMs;
    const moreForEachMs = roundTripMs - place.view.roundTripMs;
    const mains = this.#subjects(place).shown.filter((each) => each.released && !each.option);
    return mains.flatMap((subject) => {
      const seen = this.#seen(place, subject);
      const measured = medianOf(seen, medianTime);
      const newest = this.#newestOf(seen);
      const chain =
        newest &&
        this.#averageOf(countedFor(newest.measurement, newest.night.run.measurements), 'chain');
      if (measured === undefined || chain === undefined) return [];
      return [
        {
          tool: this.#toolOf(seen),
          ...{ responseTimeMs: toWhole(measured + chain * moreForEachMs), roundTripMs },
          from: {
            ...{ measuredMs: toMs(measured), queriesThatWaitForEachOther: toCpuMs(chain) },
            moreForEachMs,
          },
        },
      ];
    });
  }

  #atOtherConditions({ task, view, runtime }: Place): ViewAnswer['atOtherConditions'] {
    const neighbours = [ALONE, ALONE_YOUNG, ALONE_MAXIMUM, ...TRAFFIC.slice(-2, -1)];
    const onOther = runtime === 'node' ? 'bun' : 'node';
    const others = [...neighbours, TRAFFIC_MAXIMUM, TRAFFIC_MAXIMUM_5MS]
      .filter((each) => each.name !== view.name && viewsOf(task).includes(each))
      .map((other) => ({ place: { task, view: other, runtime }, what: viewText(other) }));
    return [
      {
        place: { task, view, runtime: onOther },
        what: `the same on ${RUNTIMES[onOther]}`,
      } as const,
      ...others,
    ].flatMap(({ place, what }) => {
      const ways = this.#subjects(place).shown.filter(
        (each) => each.released && (each.option === undefined || each.option === view.option),
      );
      if (ways.length === 0) return [];
      const figures = ways.map((subject) => this.#figure(place, subject));
      const isOfMaximum = figures.some((each) => each.requestsPerSecond);
      const hasOtherLoads = isMaximum(place.view) || place.view.shareOfMaximum !== undefined;
      return [
        {
          address: textOfAddress({ page: 'view', ...place, night: this.#date }),
          what,
          figure: isOfMaximum ? ('requestsPerSecond' as const) : ('medianMs' as const),
          ...(hasOtherLoads && !isOfMaximum && { otherLoads: true as const }),
          figures: figures.map((each) => {
            const spread = isOfMaximum ? each.requestsPerSecond : each.responseTimeMs;
            return {
              ...{ tool: each.tool, state: each.state },
              ...(each.way.role !== 'main' && { way: each.way.name }),
              ...(spread && { median: spread.median }),
              ...(isOfMaximum && each.atLeast && { atLeast: true as const }),
              ...(each.source !== undefined && { source: each.source }),
            };
          }),
        },
      ];
    });
  }

  /** By the SQL that the main ways of both versions of Prisma send for the task, whatever the answer shows. */
  #causes({ task, runtime }: Place): ViewAnswer['causes'] {
    const causes = CAUSES[task] ?? [];
    if (causes.length === 0) return [];
    const ofPrisma = this.#queries({ task, runtime, view: ALONE }).filter(
      ({ tool, way }) => tool.released && tool.name !== 'pg' && way.role === 'main',
    );
    const sentNow = new Set(
      ofPrisma.flatMap(({ bySize }) => bySize.flatMap(({ statements }) => statements)),
    );
    return causes.map((cause) => {
      const gone = cause.judgedQueries.filter((id) => !sentNow.has(id));
      const isSame = gone.length === 0 && sentNow.size === new Set(cause.judgedQueries).size;
      const isRead = cause.judgedQueries.every((id) => this.#sources.sql.has(id));
      const because =
        ofPrisma.length < 2
          ? 'the SQL of both versions of Prisma is not known for these nights'
          : !isSame
            ? 'the SQL that Prisma sends has changed since'
            : isRead
              ? undefined
              : 'its SQL has not been read yet';
      return {
        ...{ ...cause, confirmed: because === undefined },
        ...(because !== undefined && { because }),
        ...(ofPrisma.length >= 2 && gone.length > 0 && { notSentAnyMore: gone }),
      };
    });
  }

  #sql(queries: ViewAnswer['queries']): ViewAnswer['sql'] {
    if (queries.length === 0) return null;
    const source = `${this.#newestFile()}#/sqlTexts`;
    const ids = new Set(
      queries
        .filter(({ tool }) => tool.released)
        .flatMap(({ bySize }) => bySize.flatMap(({ statements }) => statements)),
    );
    const read = [...ids].flatMap((id) => {
      const text = this.#sources.sql.get(id);
      return text === undefined ? [] : [[id, text] as const];
    });
    return read.length === ids.size
      ? { shown: true, texts: Object.fromEntries(read), source }
      : { shown: false, reason: 'not read yet', source };
  }

  #keptInMainWay(places: readonly Place[]): ViewAnswer['keptInMainWay'] {
    const kept = places.flatMap((place) =>
      this.#subjects(place).shown.flatMap((subject) => {
        const { option, ...main } = subject;
        const tasks = this.#wayOf(this.#seen(place, subject)).mainWayFor ?? [];
        return option === undefined || !subject.released
          ? []
          : tasks.map((task) => {
              const alone = { ...place, task, view: ALONE };
              const comparison = this.#comparison(alone, subject, main, 'responseTime');
              const address = textOfAddress({ page: 'view', ...alone, night: this.#date });
              return {
                ...{ task, address },
                comparison: { runtime: RUNTIMES[place.runtime], ...comparison },
              };
            });
      }),
    );
    return [...new Map(kept.map((each) => [JSON.stringify(each), each])).values()];
  }

  #foot(task: Task | undefined, view: View | undefined, leftOut: readonly Subject[]): Foot {
    const isOfMaximum = view === undefined || isMaximum(view) || task === WHOLE_TRAFFIC;
    const isAlone = view !== undefined && !waysOfWholeTraffic(view);
    // Without a task, it is the front page.
    const hasLittleTraffic = view?.step === 'alone, little traffic' || task === undefined;
    const hasMemory = view === undefined || view.name === TRAFFIC_MAXIMUM_5MS.name;
    return {
      meaning: {
        carriesOver: [
          MEANING.queries,
          MEANING.distance,
          ...(hasLittleTraffic ? [MEANING.littleTraffic] : []),
          MEANING.cpuTime,
        ],
        doesNotCarryOver: [
          ...[MEANING.machine, MEANING.ownCode],
          ...(hasLittleTraffic && view !== undefined ? [] : [MEANING.underLoad]),
          ...(isOfMaximum ? [MEANING.upperBound] : []),
        ],
      },
      notMeasured: [
        ...(isAlone ? [NOT_MEASURED.aloneFar] : []),
        ...(hasMemory ? [NOT_MEASURED.memory] : []),
        ...(task === undefined || task === WHOLE_TRAFFIC
          ? [NOT_MEASURED.memoryOverTime, NOT_MEASURED.coldStart, NOT_MEASURED.singleCalls]
          : []),
        ...leftOut.map(({ name, option }) => ({
          what: `${name} with ${nameOfWay(option)} here`,
          reason: 'left out on purpose',
        })),
        ...[NOT_MEASURED.databases, NOT_MEASURED.orms],
      ],
      documentation: (task && TASK_TEXTS[task]?.documentation) ?? [],
      howMeasured: '/orm/test-conditions',
      resultsFile: this.#newestFile(),
      licence: 'Apache-2.0',
    };
  }

  #task(place: Place): ViewAnswer['task'] {
    const text = TASK_TEXTS[place.task];
    const newest = this.#subjects(place)
      .shown.map((subject) => this.#newestOf(this.#seen(place, subject)))
      .reduce((a, b) => (b && (!a || b.night.date > a.night.date) ? b : a), undefined);
    if (!text || !newest) throw new Error(`There are no results for "${place.task}" here.`);
    const { version, shares } = newest.measurement.task;
    const { name, term, description } = text;
    return { name, term, version, description, ...(shares && { sharesPercent: shares }) };
  }

  #view(address: Extract<Address, { page: 'view' }>): ViewAnswer {
    const { task, view, runtime } = address;
    const place = { task, view, runtime };
    const { shown, leftOut } = this.#subjects(place);
    if (shown.length === 0) {
      throw new Error(
        `There are no results at ${textOfAddress({ ...address, night: this.#date })}.`,
      );
    }
    const isWhole = task === WHOLE_TRAFFIC;
    const queries = isWhole ? [] : this.#queries(place);
    const better = WHAT_TO_WRITE[task];
    const betterView = better && wayViewOf(better.way);
    const kept = isWhole ? this.#keptInMainWay([place]) : undefined;
    const maximum = this.#maximumOfWays(place, shown);
    const shares = this.#task(place).sharesPercent ?? {};
    const conditions = this.#conditions([place]);
    const part = this.#part(place);
    const timeParts = view.step === 'alone, little traffic' ? this.#timeParts(place) : [];
    const atOtherConditions = this.#atOtherConditions(place);
    const ms = isWritingShopRequest(task) ? conditions.minWalWriteMs : undefined;
    const hasMaximum =
      [...part.figures, ...(maximum?.figures ?? [])].some((each) => each.requestsPerSecond) ||
      atOtherConditions.some(({ figure }) => figure === 'requestsPerSecond');
    const walNotes = ms !== undefined && {
      ...(hasMaximum && { maximum: noteOnMaximum(ms) }),
      ...(timeParts.length > 0 && { notExplained: noteOnNotExplained(ms, '"Not explained"') }),
    };
    return {
      kind: 'view',
      ...this.#head(address, [place]),
      ...{
        view: viewText(view, isWhole),
        task: this.#task(place),
        conditions,
      },
      ...part,
      ...(maximum && { maximum }),
      ...(kept?.length && { keptInMainWay: kept }),
      timeParts,
      ...(walNotes && { walNotes }),
      queries,
      code: this.#code(place, isWhole ? (Object.keys(shares) as Task[]) : [task]),
      sql: this.#sql(queries),
      causes: this.#causes(place),
      whatToWrite:
        better && betterView
          ? {
              ...{ ...better, way: nameOfWay(better.way) },
              page: textOfAddress({
                ...{ page: 'view', task, runtime, view: betterView, night: this.#date },
              }),
            }
          : null,
      calculated: this.#calculated(place),
      atOtherConditions,
      ...this.#foot(task, view, leftOut),
    };
  }

  /**
   * In the category page, the list and its total come at the same time, so only the maximum shows what counting the links
   * gains. Whoever looks at a single way of a request wants to know both.
   */
  #maximumOfWays(place: Place, shown: readonly Subject[]): ViewAnswer['maximum'] {
    const { view, task, runtime } = place;
    const option =
      view.option ??
      (view.name === ALONE.name
        ? shown.find((each) => each.option === 'links counted')?.option
        : undefined);
    if (option === undefined) return undefined;
    const atMaximum: Place = {
      task,
      runtime,
      view: { ...ALONE_MAXIMUM, name: `maximum of ${option}`, option },
      shownIn: ALONE_MAXIMUM,
    };
    const { figures, comparisons, withoutComparison } = this.#part(atMaximum);
    if (figures.length === 0) return undefined;
    return {
      address: textOfAddress({
        page: 'view',
        task,
        runtime,
        view: ALONE_MAXIMUM,
        night: this.#date,
      }),
      ...{ figures, comparisons, withoutComparison },
    };
  }

  #onBoth(task: Task, view: View): { places: Place[]; part: Part } {
    const places = (['node', 'bun'] as const)
      .map((runtime) => ({ task, view, runtime }))
      .filter((place) => this.#subjects(place).shown.length > 0);
    const parts = places.map((place) => {
      const part = this.#part(place);
      const { runtime } = this.#conditions([place]);
      const on = runtime === undefined ? {} : { runtime };
      return {
        figures: part.figures.map((each) => ({ ...on, ...each })),
        comparisons: part.comparisons.map((each) => ({ ...on, ...each })),
        withoutComparison: part.withoutComparison,
      };
    });
    const without = parts.flatMap(({ withoutComparison }) => withoutComparison);
    return {
      places,
      part: {
        figures: parts.flatMap(({ figures }) => figures),
        comparisons: parts.flatMap(({ comparisons }) => comparisons),
        withoutComparison: [
          ...new Map(without.map((each) => [JSON.stringify(each), each])).values(),
        ],
      },
    };
  }

  #frontPage(): FrontPage {
    const address = { page: 'front', night: this.#date } as const;
    const whole = [TRAFFIC_MAXIMUM, TRAFFIC_MAXIMUM_5MS].map((view) => ({
      ...{ view, ...this.#onBoth(WHOLE_TRAFFIC, view) },
    }));
    const [place] = whole.flatMap(({ places }) => places);
    if (!place) throw new Error(`The night of ${this.#date} has no results of the whole traffic.`);
    const shares = Object.entries(this.#task(place).sharesPercent ?? {}) as [Task, number][];
    const ofTasks = shares.map(([task, percent]) => ({
      ...{ task, percent, ...this.#onBoth(task, ALONE) },
    }));
    const places = [...ofTasks, ...whole].flatMap((each) => each.places);
    const kept = this.#keptInMainWay(whole[0]?.places ?? []);
    /** The front page answers whether to take Prisma 8 or 7. The rest stands on the page of each task. */
    const isOfVersions = (kind: Kind) => (each: Comparison) =>
      each.figure === kind &&
      each.ofWay === undefined &&
      each.of.name === 'Prisma 8' &&
      each.with.name === 'Prisma 7';
    return {
      kind: 'front page',
      ...this.#head(address, places),
      conditions: this.#conditions(places),
      requests: ofTasks.map(({ task, percent, part }) => ({
        ...{ task, name: TASK_TEXTS[task]?.name ?? task, shareOfTrafficPercent: percent },
        address: addressOfPage(task, this.#date),
        ...{ load: { perSecond: ALONE.perSecond ?? 0 }, roundTripMs: ALONE.roundTripMs },
        figures: part.figures.filter(({ way }) => way.role === 'main'),
        comparisons: part.comparisons.filter(isOfVersions('responseTime')),
      })),
      maximum: whole.flatMap(({ view: { roundTripMs }, part }) =>
        part.figures.map((each) => ({ roundTripMs, ...each })),
      ),
      maximumComparisons: whole.flatMap(({ view: { roundTripMs }, part }) =>
        part.comparisons
          .filter(isOfVersions('maximumWholeTraffic'))
          .map((each) => ({ roundTripMs, ...each })),
      ),
      ...(kept?.length && { keptInMainWay: kept }),
      ...this.#foot(undefined, undefined, []),
    };
  }

  #underLoad(): UnderLoad {
    const address = { page: 'under load', night: this.#date } as const;
    const all = viewsOf(WHOLE_TRAFFIC)
      .map((view) => ({ view, ...this.#onBoth(WHOLE_TRAFFIC, view) }))
      .filter(({ places }) => places.length > 0);
    const places = all.flatMap((each) => each.places);
    const [place] = places;
    if (!place) throw new Error(`The night of ${this.#date} has no results of the whole traffic.`);
    const task = this.#task(place);
    const atMaximum = all.find(({ view }) => view.name === TRAFFIC_MAXIMUM.name)?.places ?? [];
    const kept = this.#keptInMainWay(atMaximum);
    return {
      kind: 'under load',
      ...this.#head(address, places),
      ...{ task, conditions: this.#conditions(places) },
      loads: all.map(({ view, places: on, part }) => ({
        ...{ view: view.name, what: viewText(view), roundTripMs: view.roundTripMs },
        load: this.#conditions(on.slice(0, 1)).load ?? { atOnce: 0 },
        addresses: on.map((each) => textOfAddress({ page: 'view', ...each, night: this.#date })),
        ...part,
      })),
      ...(kept?.length && { keptInMainWay: kept }),
      code: atMaximum
        .slice(0, 1)
        .flatMap((each) => this.#code(each, Object.keys(task.sharesPercent ?? {}) as Task[])),
      ...this.#foot(WHOLE_TRAFFIC, undefined, []),
    };
  }
}
