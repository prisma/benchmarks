import { clientNameOf, type Run } from '../results.ts';
import { tablesOf } from '../tables.ts';
import { quoted } from './untrusted-run.ts';

/** A night begins every 24 hours. If the newest one began longer ago than this, one is missing. */
const LATE_AFTER_HOURS = 30;

export const hoursSince = ({ start }: Run, now: Date) =>
  (now.getTime() - Date.parse(start)) / 3_600_000;

const byClientOf = ({ measurements }: Run) =>
  Map.groupBy(measurements, ({ tool, way, conditions }) =>
    clientNameOf(tool, way, conditions.runtime),
  );

/** Whether every server had its turn. */
export const isComplete = (run: Run) => byClientOf(run).size === run.clientOrder.length;

const WHAT_HAPPENED = {
  'wrong answers': 'it gave wrong answers, so it has no figures for them',
  'the test failed': 'the benchmark itself failed, which says nothing about the tool',
};

/** What is wrong with a night, in words for the page and for the issue. Nothing if it is as it should be. */
export function nightProblemsOf(run: Run): string[] {
  const byClient = byClientOf(run);
  const problems: string[] = [];
  if (!isComplete(run)) {
    problems.push(
      `it ended early: ${byClient.size} of ${run.clientOrder.length} servers were measured`,
    );
  }
  for (const [client, all] of byClient) {
    // What could be counted doesn't show that anything could be measured, and the other way round.
    const isCounting = ({ step }: (typeof all)[number]) => step === 'counting queries';
    const timed = all.filter((each) => !isCounting(each));
    const uncounted = all.find((each) => isCounting(each) && each.missing);
    const reasons = new Set(
      timed.flatMap(({ missing }) =>
        missing?.reason === 'wrong answers' || missing?.reason === 'the test failed'
          ? [missing.reason]
          : [],
      ),
    );
    if (timed.every(({ figures }) => figures === undefined)) {
      problems.push(`${client} has no figures: ${quoted(timed[0]?.missing?.details)}`);
    } else {
      for (const reason of reasons) problems.push(`${client}: ${WHAT_HAPPENED[reason]}`);
      if (uncounted && reasons.size === 0) {
        problems.push(
          `The queries of ${client} could not be counted: ${quoted(uncounted.missing?.details)}`,
        );
      }
    }
  }
  return problems;
}

/** What somebody has to look at today. Nothing if the last night came and is as it should be. */
export function lastNightProblem(last: Run | undefined, now: Date): string | undefined {
  if (last === undefined) return 'There are no results of a night yet.';
  if (hoursSince(last, now) > LATE_AFTER_HOURS) {
    return `No results have come since the night that began on ${last.start.slice(0, 16).replace('T', ' at ')} UTC. On the machine that measures, the logs of a week are in ~/logs, and \`systemctl status shop-night\` says how the last one ended.`;
  }
  const problems = nightProblemsOf(last);
  if (problems.length === 0) return undefined;
  return `The night that began on ${last.start.slice(0, 10)} has problems:\n\n${problems.map((each) => `- ${each}`).join('\n')}`;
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
    const state = run ? nightProblemsOf(run).join('; ') || 'as it should be' : 'in an older format';
    return `| ${file.slice(0, 10)} | ${state} | [data](results/${file}) |`;
  });
  return `# Trial nights of the shop

**These numbers are not for comparing tools, and not to be cited.** Every night, we measure an online shop, written with \`pg\`, Prisma 7, and the last release and the newest unreleased build of Prisma 8. We do that to find out how much the results vary. They vary a lot, because the machine shares its processor with other programs: from one run to the next, the order of two tools can turn round.

**Prisma looks better beside \`pg\` than it is,** and every night in the same way. All tools reach PostgreSQL through a proxy, because nothing of a night may run as root, and the proxy slows \`pg\` down the most. In a first comparison, with one short run, it lowered the maximums of \`pg\` by up to about a quarter, and those of all tools by 7% in the median.

How it is measured stands in [the README](https://github.com/prisma/benchmarks/blob/performance-site/README.md#measure-it).

## The last night

${last ? tablesOf(last) : 'No night can be shown.'}

## All nights

| Began on | State | |
|---|---|---|
${list.join('\n')}
`;
}
