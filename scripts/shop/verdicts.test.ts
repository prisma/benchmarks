import assert from 'node:assert/strict';
import { test } from 'node:test';
import { quantileOf } from './counts.ts';
import type { Measurement, Run } from './results.ts';
import {
  type Change,
  checkoutOf,
  dayOf,
  type Got,
  limitedBy,
  maximumOf,
  nightOf,
  releaseOf,
  withMinWalWriteMs,
  without,
} from './site/made-nights.ts';
import {
  type Figure,
  type Finder,
  flatteredBy,
  type Kind,
  LIMITS,
  lastNightsOf,
  lastNightsOfMemory,
  lastVerdictBefore,
  limitedByOf,
  medianOf,
  type Night,
  newestValidOf,
  nightCountsOf,
  spreadOf,
  stateOf,
  verdictOn,
} from './verdicts.ts';

const finder =
  (is: (each: Measurement) => boolean): Finder =>
  (run: Run) =>
    run.measurements.find(is);
const maximum = (name: string) =>
  finder(
    ({ tool, way, step, task }) =>
      tool.name === name &&
      tool.build !== 'dev' &&
      way.option === undefined &&
      step === 'whole traffic, maximum' &&
      task.name === 'whole traffic',
  );
const checkout = (name: string, build?: string) =>
  finder(
    ({ tool, way, step, task }) =>
      tool.name === name &&
      (build === undefined ? tool.build !== 'dev' : tool.build === build) &&
      way.option === undefined &&
      step === 'alone, little traffic' &&
      task.name === 'checkout',
  );
const throughput: Figure = { better: 'higher', of: ({ figures }) => figures?.perSecond };
const time: Figure = {
  better: 'lower',
  of: ({ figures }) => figures?.responseTimes && quantileOf(figures.responseTimes, 0.5),
};
const maxima = { of: maximum('Prisma 8'), with: maximum('Prisma 7') };
const checkouts = { of: checkout('Prisma 8'), with: checkout('Prisma 7') };

const PRISMA_8: Got[] = [1190, 'the tool failed', 1250, 1230, 'the tool failed', 1240, 1220];
const PRISMA_7: Got[] = [1400, 1380, 1420, 1410, 1430, 1410, 1390];

const nightsWith = (
  make: (name: string, got: Got) => Change,
  ofPrisma8: readonly Got[],
  ofPrisma7: readonly Got[],
  first = 1,
): Night[] =>
  ofPrisma8.map((got, i) =>
    nightOf(first + i, [make('Prisma 8', got), make('Prisma 7', ofPrisma7[i] as Got)]),
  );
const onMaxima = (nights: Night[], n = nights.length) =>
  verdictOn(nights, dayOf(n), maxima, 'maximumWholeTraffic', throughput);
const onCheckouts = (nights: Night[], n: number, limits = LIMITS) =>
  verdictOn(nights, dayOf(n), checkouts, 'responseTime', time, limits);
const sevenOf = <T>(value: T): T[] => Array.from({ length: 7 }, () => value);

test('a night on which a tool failed counts as worse than every other', () => {
  const nights = nightsWith(maximumOf, PRISMA_8, PRISMA_7);
  const { result, medians, better, ratio } = onMaxima(nights);
  assert.deepEqual(
    { result, medians, better, ratio: ratio?.toFixed(2) },
    {
      result: 'clear difference',
      medians: { of: 1220, with: 1410 },
      better: 'with',
      ratio: '1.16',
    },
  );
  assert.deepEqual(nightCountsOf(lastNightsOf(nights, dayOf(7), maxima.of)), {
    ...{ valid: 7, of: 7 },
    withoutFigure: [{ reason: 'the tool failed', nights: 2, countsAs: 'worst' }],
  });
});

test('with older nights in their place, the same would be no clear difference', () => {
  const [one, , three, four, , six, seven] = PRISMA_8 as number[];
  const older = [1240, 1250, one, three, four, six, seven] as number[];
  const { result, better, ratio } = onMaxima(nightsWith(maximumOf, older, PRISMA_7));
  assert.equal(result, 'no clear difference');
  assert.equal(better, 'with');
  assert.equal(ratio?.toFixed(2), '1.14');
});

test('with four failed nights, a tool fails at this load, and the comparison has no ratio', () => {
  const four: Got[] = [...Array<Got>(4).fill('the tool failed'), 1240, 1250, 1230];
  const nights = nightsWith(maximumOf, four, PRISMA_7);
  const seen = lastNightsOf(nights, dayOf(7), maxima.of);
  assert.equal(stateOf(seen), 'fails at this load');
  assert.equal(spreadOf(seen, throughput), undefined);
  const { result, ratio, better, because } = onMaxima(nights);
  assert.deepEqual(
    { result, ratio, better, because },
    {
      ...{ result: 'no figure', ratio: undefined, better: undefined },
      because: { side: 'of', state: 'fails at this load', nights: 4 },
    },
  );
});

test('three nights that were too much leave the worst of the others as the median', () => {
  const three: Got[] = [...Array<Got>(3).fill('the tool failed'), 1240, 1250, 1230, 1260];
  const seen = lastNightsOf(nightsWith(maximumOf, three, PRISMA_7), dayOf(7), maxima.of);
  assert.equal(stateOf(seen), 'measured');
  assert.equal(medianOf(seen, throughput), 1230);
});

test('a mixture of failed nights and those above 80% gives both numbers and no median', () => {
  const above = 'above 80% of the maximum';
  const mixed: Got[] = ['the tool failed', above, 1240, 'the tool failed', above, 1250, 1230];
  const seen = lastNightsOf(nightsWith(maximumOf, mixed, PRISMA_7), dayOf(7), maxima.of);
  assert.equal(stateOf(seen), 'no median');
  assert.equal(medianOf(seen, throughput), undefined);
  assert.deepEqual(
    nightCountsOf(seen).withoutFigure.map(({ reason, nights }) => [reason, nights]),
    [
      [above, 2],
      ['the tool failed', 2],
    ],
  );
  const four: Got[] = [above, above, above, above, 1240, 1250, 1230];
  assert.equal(
    stateOf(lastNightsOf(nightsWith(maximumOf, four, PRISMA_7), dayOf(7), maxima.of)),
    'above 80% of its maximum',
  );
});

test('one failed night of two has no median, because one of the middle two has no number', () => {
  const seen = lastNightsOf(
    nightsWith(maximumOf, ['the tool failed', 1200], [1400, 1400]),
    ...([dayOf(2), maxima.of] as const),
  );
  assert.equal(medianOf(seen, throughput), undefined);
  assert.equal(stateOf(seen), 'no median');
});

test('a night that says nothing about the tool is skipped, and older ones take its place', () => {
  for (const reason of [
    'the test failed',
    'wrong answers',
    'not measured',
    'not installed',
  ] as const) {
    const ofPrisma8: Got[] = [20, 20, 20, reason, 20, 20, 20, 20];
    const nights = nightsWith(checkoutOf, ofPrisma8, Array(8).fill(16));
    const seen = lastNightsOf(nights, dayOf(8), checkouts.of);
    assert.deepEqual(nightCountsOf(seen), {
      ...{ valid: 7, of: 7 },
      withoutFigure: [{ reason, nights: 1, countsAs: 'skipped' }],
    });
    const { result, nights: compared } = onCheckouts(nights, 8);
    assert.deepEqual([result, compared], ['clear difference', 7]);
  }
});

test('if every tool fails, such as when no server starts, the test failed, and the night is skipped', () => {
  const failed = (names: readonly string[]) =>
    nightOf(8, [
      ({ figures, ...each }) =>
        figures && names.includes(each.tool.name)
          ? without({ figures, ...each }, 'the tool failed')
          : undefined,
    ]);
  const pgWithout = (reason: 'not measured' | 'not installed') =>
    nightOf(8, [
      ...[checkoutOf('Prisma 8', 'the tool failed'), checkoutOf('Prisma 7', 'the tool failed')],
      checkoutOf('pg', reason),
    ]);
  const before = nightsWith(checkoutOf, sevenOf(20), sevenOf(16));
  const lastOf = (last: Night) => lastNightsOf([...before, last], dayOf(8), checkouts.of)[0];
  assert.deepEqual(
    [
      failed(['Prisma 8', 'Prisma 7', 'pg']),
      failed(['Prisma 8', 'Prisma 7']),
      pgWithout('not measured'),
      pgWithout('not installed'),
    ]
      .map(lastOf)
      .map((each) => [each?.reason, each?.countsAs]),
    [
      ['the test failed', 'skipped'],
      ['the tool failed', 'worst'],
      ['the tool failed', 'worst'],
      ['the tool failed', 'worst'],
    ],
  );
  const nights = [...before, failed(['Prisma 8', 'Prisma 7', 'pg'])];
  assert.deepEqual(
    [onCheckouts(nights, 8).result, onCheckouts(nights, 8).nights],
    ['clear difference', 7],
  );
});

test('if pg answers wrongly, the test failed, also for the tools that have figures', () => {
  const nights = [
    ...nightsWith(checkoutOf, sevenOf(20), sevenOf(16)),
    nightOf(8, [
      ...[checkoutOf('Prisma 8', 90), checkoutOf('Prisma 7', 16)],
      checkoutOf('pg', 'wrong answers'),
    ]),
  ];
  const seen = lastNightsOf(nights, dayOf(8), checkouts.of);
  assert.deepEqual([seen[0]?.reason, seen[0]?.countsAs], ['the test failed', 'skipped']);
  assert.equal(spreadOf(seen, time)?.highestNight.toFixed(0), '20');
});

test('the compared medians come from the nights that both have', () => {
  // On nights 6 to 8, Prisma 7 has no valid figure. Then Prisma 8 was slower.
  const nights = nightsWith(...([checkoutOf, [10, 10, 10, 10, 10, 30, 30, 30, 30, 10]] as const), [
    10,
    10,
    10,
    10,
    10,
    ...Array<Got>(3).fill('the test failed'),
    10,
    10,
  ]);
  const { medians, result, nights: compared } = onCheckouts(nights, 10);
  assert.equal(compared, 7);
  assert.equal(result, 'no clear difference');
  assert.equal(medians.of?.toFixed(0), '10');
  const own = medianOf(lastNightsOf(nights, dayOf(10), checkouts.of), time);
  assert.equal(own?.toFixed(0), '30');
});

test('nights reach back two weeks at most', () => {
  const nights = nightsWith(checkoutOf, Array(4).fill(20), Array(4).fill(16));
  const later = nightsWith(checkoutOf, Array(3).fill(20), Array(3).fill(16), 15);
  const { result, nights: compared } = onCheckouts([...nights, ...later], 17);
  assert.deepEqual([result, compared], ['too few nights', 4]);
});

test('after a release, the last verdict stands until the new version has its own', () => {
  const before = nightsWith(checkoutOf, sevenOf(20), sevenOf(16));
  const after = Array.from({ length: 7 }, (_, i) =>
    nightOf(8 + i, [
      ...[checkoutOf('Prisma 8', 16.1), checkoutOf('Prisma 7', 16)],
      releaseOf('Prisma 8', '8.1.0'),
    ]),
  );
  const nights = [...before, ...after];
  const second = onCheckouts(nights, 9);
  assert.deepEqual([second.result, second.nights, second.ratio], ['too few nights', 2, undefined]);
  const last = lastVerdictBefore(nights, dayOf(9), checkouts, 'responseTime', time);
  assert.equal(last?.date, dayOf(7));
  assert.equal(last?.verdict.result, 'clear difference');
  assert.equal(last?.verdict.seen.of[0]?.measurement?.tool.version, '8.0.1');
  assert.equal(onCheckouts(nights, 14).result, 'no clear difference');
});

test('without any verdict from before, there is none', () => {
  const nights = nightsWith(checkoutOf, [20, 20], [16, 16]);
  assert.equal(lastVerdictBefore(nights, dayOf(2), checkouts, 'responseTime', time), undefined);
});

test('an unreleased build gets no verdict', () => {
  const sides = { of: checkout('Prisma 8', 'dev'), with: checkout('Prisma 7') };
  assert.throws(
    () => verdictOn([nightOf(1)], dayOf(1), sides, 'responseTime', time),
    /unreleased build gets no verdict/,
  );
});

test('another engine or network begins a new median, and a new version of the engine does not', () => {
  const nightsIn = (engine: string, network: string) => [
    ...nightsWith(checkoutOf, sevenOf(20), sevenOf(16)),
    nightOf(8, [checkoutOf('Prisma 8', 20), checkoutOf('Prisma 7', 16)], {
      databaseContainer: { engine, network },
    }),
  ];
  for (const [engine, network, compared] of [
    ['docker 29.1.0', 'none', 1],
    ['podman 4.9.3', 'bridge', 1],
    ['podman 4.9.4', 'none', 7],
  ] as const) {
    assert.equal(onCheckouts(nightsIn(engine, network), 8).nights, compared);
  }
});

test('another length of a write of the log begins a new median, and so does the first one', () => {
  const comparedWith = (before: readonly Change[], now: Change) =>
    onCheckouts([...[1, 2].map((n) => nightOf(n, before)), nightOf(3, [now])], 3).nights;
  assert.equal(comparedWith([], withMinWalWriteMs(1)), 1);
  assert.equal(comparedWith([withMinWalWriteMs(1)], withMinWalWriteMs(2)), 1);
  assert.equal(comparedWith([withMinWalWriteMs(1)], withMinWalWriteMs(1)), 3);
});

test('no verdict from before is shown once we changed the log, the engine or the network', () => {
  const before = nightsWith(checkoutOf, sevenOf(20), sevenOf(16));
  const release = [
    ...[checkoutOf('Prisma 8', 20), checkoutOf('Prisma 7', 16)],
    releaseOf('Prisma 8', '8.1.0'),
  ];
  const lastBefore = (night: Night) =>
    lastVerdictBefore([...before, night], dayOf(8), checkouts, 'responseTime', time);
  const container = (engine: string, network: string) => ({
    databaseContainer: { engine, network },
  });
  assert.equal(lastBefore(nightOf(8, release))?.date, dayOf(7));
  assert.equal(lastBefore(nightOf(8, [...release, withMinWalWriteMs(1)])), undefined);
  assert.equal(lastBefore(nightOf(8, release, container('docker 29.1.0', 'none'))), undefined);
  assert.equal(lastBefore(nightOf(8, release, container('podman 4.9.3', 'bridge'))), undefined);
  // Nor if the tool could not even be installed that night, so that it has no figures of the new condition.
  const notInstalled = [
    ...[
      checkoutOf('Prisma 8', 'not installed'),
      releaseOf('Prisma 8', 'unknown'),
      withMinWalWriteMs(1),
    ],
  ];
  const nights = [...before, nightOf(8, notInstalled)];
  assert.equal(onCheckouts(nights, 8).ratio, undefined);
  assert.equal(lastVerdictBefore(nights, dayOf(8), checkouts, 'responseTime', time), undefined);
});

test('a new minor version of Bun, or a major one of Node, begins a new median', () => {
  const on =
    (runtime: string): Change =>
    (each) => ({ ...each, conditions: { ...each.conditions, runtime } });
  const comparedWith = (before: string, now: string) =>
    onCheckouts([...[1, 2].map((n) => nightOf(n, [on(before)])), nightOf(3, [on(now)])], 3).nights;
  assert.equal(comparedWith('Bun 1.5.0', 'Bun 1.6.0'), 1);
  assert.equal(comparedWith('Bun 1.5.0', 'Bun 1.5.1'), 3);
  assert.equal(comparedWith('Node 24.24.0', 'Node 26.0.0'), 1);
  assert.equal(comparedWith('Node 24.24.0', 'Node 24.25.0'), 3);
});

test('a new limit holds from its first night on, and not for an earlier one', () => {
  const nights = nightsWith(checkoutOf, Array(8).fill(20), Array(8).fill(16));
  const [first] = LIMITS;
  assert.ok(first);
  const wider = {
    ...{ ...first, from: dayOf(8) },
    of: { ...first.of, responseTime: { percent: 50, atLeastMs: 0.3 } },
  };
  const limits = [...LIMITS, wider];
  assert.equal(onCheckouts(nights, 7, limits).result, 'clear difference');
  const newest = onCheckouts(nights, 8, limits);
  assert.equal(newest.result, 'no clear difference');
  assert.equal(newest.limit?.percent, 50);
});

test('for a short time, 15% is not enough', () => {
  assert.equal(
    onCheckouts(nightsWith(checkoutOf, sevenOf(1.2), sevenOf(1)), 7).result,
    'no clear difference',
  );
});

test('with more nights in a row asked for, a difference counts only after them', () => {
  const [first] = LIMITS;
  assert.ok(first);
  const limits = [{ ...first, nightsInARow: 3 }];
  // From night 4 on, Prisma 8 is slower, so its median is beyond the limit from night 7 on, the first with seven nights.
  const ofPrisma8 = [16, 16, 16, ...Array<number>(7).fill(20)];
  const nights = nightsWith(checkoutOf, ofPrisma8, Array(10).fill(16));
  assert.equal(onCheckouts(nights, 7).result, 'clear difference');
  const results = [7, 8, 9, 10].map((n) => onCheckouts(nights, n, limits));
  assert.deepEqual(
    results.map(({ result }) => result),
    ['too few nights', 'too few nights', 'clear difference', 'clear difference'],
  );
  assert.equal(results[0]?.ratio, undefined);
  const back = [
    ...nights.slice(0, 8),
    ...nightsWith(checkoutOf, [10, 10, 10, 10], [16, 16, 16, 16], 9),
  ];
  // Night 12 is the first on which the median has crossed to the other side.
  assert.equal(onCheckouts(back, 12, limits).result, 'no clear difference');
});

test('a ratio of maxima errs for the tool whose rival could answer more', () => {
  assert.equal(flatteredBy('app', 'app'), undefined);
  assert.equal(flatteredBy('app', 'database'), 'of');
  assert.equal(flatteredBy('connections', 'app'), 'with');
  assert.equal(flatteredBy('unknown', 'database'), 'either');
});

test('what limited a maximum is what most nights say', () => {
  const nightsOf = (...limits: ('app' | 'database' | 'connections')[]) =>
    limits.map((what, i) => nightOf(i + 1, [limitedBy('Prisma 8', what)]));
  const named = (nights: Night[]) =>
    limitedByOf(lastNightsOf(nights, dayOf(nights.length), maxima.of));
  assert.equal(named(nightsOf('app', 'app', 'database')), 'app');
  assert.equal(named(nightsOf('app', 'database', 'connections')), 'unknown');
  assert.equal(named(nightsOf('app', 'database')), 'unknown');
});

test('each kind of figure has its own limit, and response times under load have none', () => {
  const resultsWith = (ofPrisma7: number, ofPrisma8 = 10) => {
    const nights = nightsWith(checkoutOf, sevenOf(ofPrisma8), sevenOf(ofPrisma7));
    const resultOf = (kind: Kind) => verdictOn(nights, dayOf(7), checkouts, kind, time).result;
    return {
      responseTime: resultOf('responseTime'),
      cpuTime: resultOf('cpuTime'),
      cpuTimeWholeTrafficMaximum: resultOf('cpuTimeWholeTrafficMaximum'),
      maximumWholeTraffic: resultOf('maximumWholeTraffic'),
      maximumAlone: resultOf('maximumAlone'),
      responseTimeUnderLoad: resultOf('responseTimeUnderLoad'),
    };
  };
  const underLoad = { responseTimeUnderLoad: 'no verdict on this kind of figure' };
  assert.deepEqual(resultsWith(12), {
    responseTime: 'clear difference',
    cpuTime: 'no clear difference',
    cpuTimeWholeTrafficMaximum: 'no clear difference',
    maximumWholeTraffic: 'clear difference',
    maximumAlone: 'no clear difference',
    ...underLoad,
  });
  assert.equal(resultsWith(12.5).cpuTimeWholeTrafficMaximum, 'clear difference');
  assert.equal(resultsWith(12.5).cpuTime, 'no clear difference');
  // A short time has to differ by 0.3 ms, too, and CPU time doesn't.
  const short = resultsWith(0.6, 0.4);
  assert.deepEqual(
    [short.responseTime, short.cpuTime],
    ['no clear difference', 'clear difference'],
  );
  assert.deepEqual(resultsWith(13.5), {
    responseTime: 'clear difference',
    cpuTime: 'clear difference',
    cpuTimeWholeTrafficMaximum: 'clear difference',
    maximumWholeTraffic: 'clear difference',
    maximumAlone: 'clear difference',
    ...underLoad,
  });
});

test('where pg answered wrongly, a load above 80% of the maximum counts as little as any figure', () => {
  const nights = Array.from({ length: 7 }, (_, i) =>
    nightOf(i + 1, [
      checkoutOf('Prisma 8', i < 5 ? 'above 80% of the maximum' : 20),
      ...(i < 3 ? [checkoutOf('pg', 'wrong answers')] : []),
    ]),
  );
  const seen = lastNightsOf(nights, dayOf(7), checkouts.of);
  assert.equal(stateOf(seen), 'no median');
  assert.deepEqual(nightCountsOf(seen), {
    ...{ valid: 4, of: 7 },
    withoutFigure: [
      { reason: 'above 80% of the maximum', nights: 2, countsAs: 'worst' },
      { reason: 'the test failed', nights: 3, countsAs: 'skipped' },
    ],
  });
});

test('if a server ended in its warm-up, all steps of the night count as worst, and later ones are skipped', () => {
  const endedIn =
    (isInWarmUp: boolean): Change =>
    (each) => {
      if (each.tool.name !== 'Prisma 8' || each.tool.build === 'dev') return undefined;
      if (each.step === 'counting queries') return undefined;
      if (each.step !== 'warm-up') return without(each, 'not measured');
      const { missing, ...rest } = without(each, 'the tool failed');
      const { failedRequests: _, ...ended } = missing;
      return { ...rest, missing: isInWarmUp ? ended : missing };
    };
  const on = (isInWarmUp: boolean) =>
    lastNightsOf([nightOf(1, [endedIn(isInWarmUp)])], dayOf(1), checkouts.of)[0];
  assert.deepEqual([on(true)?.reason, on(true)?.countsAs], ['its server did not run', 'worst']);
  assert.deepEqual([on(false)?.reason, on(false)?.countsAs], ['not measured', 'skipped']);
  const four = Array.from({ length: 7 }, (_, i) => nightOf(i + 1, i < 4 ? [endedIn(true)] : []));
  assert.equal(stateOf(lastNightsOf(four, dayOf(7), checkouts.of)), 'its server does not run');
});

test('a single call that failed says so, also if the server of its tool did not run', () => {
  const isPrisma8 = ({ tool }: Measurement) => tool.name === 'Prisma 8' && tool.build !== 'dev';
  const night = nightOf(1, [
    (each) => {
      if (!isPrisma8(each) || each.step === 'counting queries') return undefined;
      const { missing, ...rest } = without(each, 'the tool failed');
      const { failedRequests: _, ...ended } = missing;
      const isCheckout = each.step === 'alone, little traffic' && each.task.name === 'checkout';
      const call = { task: { name: 'read 1 customer', version: 1 }, step: 'single calls' } as const;
      return { ...rest, ...(isCheckout && call), missing: ended };
    },
  ]);
  const find = finder((each) => isPrisma8(each) && each.step === 'single calls');
  assert.equal(lastNightsOf([night], dayOf(1), find)[0]?.reason, 'the tool failed');
});

test('for the highest memory, a night counts if the server ended, and not if only requests failed', () => {
  const ended: Change = (each) => {
    const failed = maximumOf('Prisma 8', 'the tool failed')(each);
    if (!failed?.missing) return undefined;
    const { failedRequests: _, ...missing } = failed.missing;
    return { ...failed, missing };
  };
  const countsWith = (change: Change) =>
    lastNightsOfMemory([nightOf(1, [change])], dayOf(1), maxima.of)[0]?.countsAs;
  assert.equal(countsWith(ended), 'worst');
  assert.equal(countsWith(maximumOf('Prisma 8', 'the tool failed')), 'skipped');
  assert.equal(countsWith(maximumOf('Prisma 8', 'ran out of memory')), 'worst');
});

test('other shares of the traffic begin a new median, also for a request within it', () => {
  const inTraffic = finder(
    ({ tool, way, step, task }) =>
      tool.name === 'pg' &&
      way.option === undefined &&
      step === 'whole traffic' &&
      task.name === 'checkout',
  );
  const otherShares: Change = (each) =>
    each.task.shares
      ? { ...each, task: { ...each.task, shares: { ...each.task.shares, checkout: 3 } } }
      : undefined;
  const nights = [nightOf(1), nightOf(2), nightOf(3, [otherShares])];
  assert.equal(lastNightsOf(nights, dayOf(2), inTraffic).length, 2);
  assert.equal(lastNightsOf(nights, dayOf(3), inTraffic).length, 1);
  assert.equal(lastNightsOf(nights, dayOf(3), checkouts.of).length, 3);
});

test('after a release that fails on its first night, the last verdict still stands', () => {
  const before = nightsWith(checkoutOf, sevenOf(20), sevenOf(16));
  const failed = nightOf(8, [
    checkoutOf('Prisma 8', 'the tool failed'),
    releaseOf('Prisma 8', '8.1.0'),
  ]);
  const nights = [...before, failed];
  assert.deepEqual(
    [onCheckouts(nights, 8).result, onCheckouts(nights, 8).nights],
    ['too few nights', 1],
  );
  const last = lastVerdictBefore(nights, dayOf(8), checkouts, 'responseTime', time);
  assert.deepEqual([last?.date, last?.verdict.result], [dayOf(7), 'clear difference']);
});

test('after seven nights with a failed test, the median is that of the nights before, and their date is known', () => {
  const nights = nightsWith(
    checkoutOf,
    [...sevenOf(20), ...sevenOf<Got>('the test failed')],
    [...sevenOf(16), ...sevenOf<Got>('the test failed')],
  );
  const seen = lastNightsOf(nights, dayOf(14), checkouts.of);
  assert.equal(spreadOf(seen, time)?.median.toFixed(0), '20');
  assert.equal(newestValidOf(seen), dayOf(7));
});
