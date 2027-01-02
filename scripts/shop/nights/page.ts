import {
  clientNameOf,
  hasOwnServers,
  isSingleCall,
  isWayOfOneRequest,
  type Measurement,
  type Missing,
  plainTextOf,
  type Run,
  STOPPED_WHILE_BUSY,
} from '../results.ts';
import { tablesOf } from '../tables.ts';
import { requireNoLinks } from './untrusted-run.ts';

/** A night begins every 24 hours. If the newest one began longer ago than this, one is missing. */
const LATE_AFTER_HOURS = 30;

export const hoursSince = ({ start }: Run, now: Date) =>
  (now.getTime() - Date.parse(start)) / 3_600_000;

const byClientOf = ({ measurements }: Run) =>
  Map.groupBy(measurements, ({ tool, way, conditions }) =>
    clientNameOf(tool, way, conditions.runtime),
  );

const hadAllServers = (run: Run) => byClientOf(run).size === run.clientOrder.length;
/** Whether every server had its turn, and the run went on to its end. */
export const isComplete = (run: Run) => hadAllServers(run) && !run.isUnfinished;

const WHAT_HAPPENED = {
  'wrong answers': (tasks: string) => `it gave wrong answers, so it has no figures for ${tasks}`,
  'the test failed': (tasks: string) =>
    `the benchmark itself failed for ${tasks}, which says nothing about the tool`,
};

/** Why a server has no figures at all, in our own words, because what a tool wrote has no place on a public page. */
const WITHOUT_FIGURES: Record<Missing['reason'], string> = {
  'above 80% of the maximum': 'its maximum is too low',
  'wrong answers': 'it gave wrong answers',
  'the tool failed': 'it failed',
  'ran out of memory': 'it ran out of memory',
  'stopped to leave memory for the others': 'it was stopped to leave memory for the others',
  'the test failed': 'the benchmark itself failed',
  'not measured': 'it was not measured',
  'left out on purpose': 'all was left out on purpose',
  'not installed': 'it could not be installed',
};

/** The task, and the way if only this request is done in it. The name of the server doesn't say that one. */
const taskOf = ({ task, way, step }: Pick<Measurement, 'task' | 'way' | 'step'>) =>
  `${step === 'memory' ? 'the memory of ' : ''}"${task.name}"${isWayOfOneRequest(way) ? ` in the way "${way.option}"` : ''}`;

/** What is wrong with a night, in words for the page and for the issue. Nothing if it is complete. */
export function nightProblemsOf(run: Run): string[] {
  const byClient = byClientOf(run);
  const problems: string[] = [];
  if (!hadAllServers(run)) {
    problems.push(
      `it ended early: ${byClient.size} of ${run.clientOrder.length} servers were measured`,
    );
  } else if (run.isUnfinished) {
    problems.push(
      'it ended early: every server was measured, but not all of what comes last, which is the new servers, the exports and the memory',
    );
  }
  for (const [client, all] of byClient) {
    // Counting queries and timing requests can fail apart from each other.
    const isCounting = ({ step }: (typeof all)[number]) => step === 'counting queries';
    const timed = all.filter((each) => !isCounting(each));
    const uncounted = all
      .filter(isCounting)
      .find(({ missing, figures }) => missing ?? figures?.queries?.recordsNotCounted);
    const whatHappenedTo = (some: typeof all) =>
      (['wrong answers', 'the test failed'] as const).flatMap((reason) => {
        const tasks = new Set(some.filter(({ missing }) => missing?.reason === reason).map(taskOf));
        // In the same order every night, although the steps are shuffled.
        return tasks.size > 0 ? [WHAT_HAPPENED[reason]([...tasks].sort().join(', '))] : [];
      });
    // They have a process of their own, so its figures must not hide a server that never ran, nor the other way round.
    const calls = timed.filter(isSingleCall);
    const ofServer = timed.filter((each) => !isSingleCall(each) && !hasOwnServers(each));
    // They have servers of their own, too, and a night that ended early has none of them.
    const ofOwnServers = timed.filter(hasOwnServers);
    const reasonWithoutFigures = (some: typeof all) =>
      some.every(({ figures }) => figures === undefined)
        ? (some[0]?.missing?.reason ?? 'not measured')
        : undefined;
    const lost = ofServer.filter(
      ({ missing }) => missing && plainTextOf(missing.details) === STOPPED_WHILE_BUSY,
    );
    const ofServerReason = reasonWithoutFigures(ofServer);
    if (lost.length > 0 && !ofServerReason) {
      const tasks = [...new Set(lost.map(taskOf))].sort().join(', ');
      problems.push(
        `${client} was still busy with old requests after a minute, so its server was stopped. It has no figures for what was left of ${tasks}`,
      );
    }
    const ofCallsReason = calls.length > 0 ? reasonWithoutFigures(calls) : undefined;
    const ofCalls = ofCallsReason
      ? [`The single calls of ${client} have no figures, because ${WITHOUT_FIGURES[ofCallsReason]}`]
      : whatHappenedTo(calls).map((what) => `${client}: ${what}`);
    ofCalls.push(...whatHappenedTo(ofOwnServers).map((what) => `${client}: ${what}`));
    if (ofServerReason) {
      const why =
        lost.length > 0
          ? 'its server was still busy with old requests after a minute, so it was stopped'
          : WITHOUT_FIGURES[ofServerReason];
      problems.push(`${client} has no figures, because ${why}`);
      if (ofCallsReason !== ofServerReason) problems.push(...ofCalls);
    } else {
      const withoutFigures = [
        ...whatHappenedTo(ofServer).map((what) => `${client}: ${what}`),
        ...ofCalls,
      ];
      problems.push(...withoutFigures);
      if (uncounted && withoutFigures.length === 0) {
        problems.push(
          `The queries of ${client}, or the records that they returned, could not all be counted, for example for ${taskOf(uncounted)}`,
        );
      }
    }
  }
  return problems.map(requireNoLinks);
}

/** What somebody has to look at today. Nothing if the last night came and is complete. */
export function lastNightProblem(last: Run | undefined, now: Date): string | undefined {
  if (last === undefined) return 'There are no results of a night yet.';
  if (hoursSince(last, now) > LATE_AFTER_HOURS) {
    return `No results have come since the night that began on ${requireNoLinks(last.start.slice(0, 16).replace('T', ' at '))} UTC. On the machine that measures, the logs of a week are in ~/logs, and \`systemctl status shop-night\` says how the last one ended.`;
  }
  const problems = nightProblemsOf(last);
  if (problems.length === 0) return undefined;
  return `The night that began on ${requireNoLinks(last.start.slice(0, 10))} has problems:\n\n${problems.map((each) => `- ${each}`).join('\n')}\n\nWhat the tools wrote about it is in the results of this night.`;
}

export interface Night {
  /** Its name begins with the date. */
  readonly file: string;
  /** Missing if this version of the benchmark can't read it, because it has an older format. */
  readonly run?: Run;
}

/** The README of the branch `shop-nights`, which holds the published results. The newest night comes first. */
export function page(nights: readonly Night[]): string {
  const last = nights.find(({ run }) => run !== undefined)?.run;
  const list = nights.map(({ file, run }) => {
    const state = run ? nightProblemsOf(run).join('; ') || 'complete' : 'in an older format';
    return `| ${file.slice(0, 10)} | ${state} | [data](results/${file}) |`;
  });
  return `# Trial nights of the shop

**These numbers are not for comparing tools, and not to be cited.** Every night, we measure an online shop, written with \`pg\`, Prisma 7, and the last release and the newest unreleased build of Prisma 8. We do that to find out how much the results vary. They vary a lot, because the machine shares its processor with other programs: from one run to the next, the order of two tools can turn round.

How it is measured stands in [the README](https://github.com/prisma/benchmarks/blob/performance-site/README.md#measure-it).

## The last night

${last ? requireNoLinks(tablesOf(last)) : 'No night can be shown.'}

## All nights

| Began on | State | |
|---|---|---|
${list.join('\n')}
`;
}
