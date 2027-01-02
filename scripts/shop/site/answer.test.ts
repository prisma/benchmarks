import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countsOf } from '../counts.ts';
import { foreignText, type Measurement, sqlIdOf, TASKS } from '../results.ts';
import type { Night } from '../verdicts.ts';
import { Answers } from './answer.ts';
import type { Answer, FrontPage, UnderLoad, ViewAnswer } from './form.ts';
import {
  type Change,
  checkoutOf,
  dayOf,
  limitedBy,
  maximumOf,
  nightOf,
  PLANTED,
  releaseOf,
  withMinWalWriteMs,
  without,
} from './made-nights.ts';
import { markdownOf, WORDS } from './markdown.ts';
import type { Sources } from './sources.ts';
import { addressFrom, PAGES, viewsOf } from './views.ts';

const PLANTED_SQL = "select 'PLANTED by somebody else'";
const DEV_COMMIT = '14fb5bb134bd46fe95a379d17c0aef87862f7a0e';
const CODE = `const SQL = 'select 1';
export const callsOf = (db) => ({
  async checkout(id) {
    return db.query(SQL, [id]);
  },
});
export const otherWays = {
  'fewer-calls': {
    checkout: (id) => db.fewer(id),
  },
};
`;
const SOURCES: Sources = {
  fileAt: () => CODE,
  sql: new Map(),
  builtOn: new Map([[DEV_COMMIT, '2026-12-31']]),
};

const answer = (nights: readonly Night[], address: string, sources = SOURCES) => {
  const asked = addressFrom(address);
  const night = asked.night === 'newest' ? (nights.at(-1)?.date ?? '') : asked.night;
  return new Answers(nights, night, sources).answer(asked);
};
const viewOf = (nights: readonly Night[], name: string, sources = SOURCES) =>
  answer(nights, name, sources) as ViewAnswer;

const CHECKOUT = '/orm/checkout/postgresql/newest/node/alone';
const MAXIMUM = '/orm/under-load/postgresql/newest/node/traffic-maximum';
const AT_80 = '/orm/under-load/postgresql/newest/node/traffic-80-percent';

const fewFailed: Change = (each) =>
  each.figures && each.task.name === 'checkout'
    ? {
        ...each,
        figures: {
          ...each.figures,
          failedRequests: { failed: 1, sent: 300, firstFailure: foreignText(PLANTED) },
        },
      }
    : undefined;
const oneDayLater =
  (commit: string): Change =>
  (each) =>
    each.tool.build === 'dev'
      ? { ...each, tool: { ...each.tool, version: '8.1.0-dev.52', commit } }
      : undefined;
const failsAt =
  (name: string, step: Measurement['step']): Change =>
  (each) =>
    each.tool.name === name && each.step === step ? without(each, 'the tool failed') : undefined;

const sqlTexts = { [sqlIdOf(PLANTED_SQL)]: foreignText(PLANTED_SQL) };
/** Ten nights with about everything that can happen. The fourth is missing. */
const NIGHTS: Night[] = [1, 2, 3, 5, 6, 7, 8, 9, 10].map((n) =>
  nightOf(
    n,
    [
      ...[checkoutOf('Prisma 8', 19 + n / 10), checkoutOf('Prisma 7', 15 + n / 7)],
      ...[maximumOf('Prisma 8', 1200 + n), limitedBy('pg', 'database')],
      ...(n % 3 === 0 ? [maximumOf('Prisma 8', 'the tool failed')] : []),
      ...(n === 7 ? [checkoutOf('Prisma 7', 'the test failed'), oneDayLater('a'.repeat(40))] : []),
      ...(n > 4 ? [failsAt('pg', 'whole traffic')] : []),
      ...(n === 2 ? [fewFailed] : []),
      ...(n > 9 ? [releaseOf('Prisma 7', '7.11.0')] : []),
    ],
    { sqlTexts },
  ),
);

const allAddresses = TASKS.flatMap((task) =>
  viewsOf(task).map(({ name }) => `/orm/${PAGES[task]}/postgresql/newest/node/${name}`),
).filter((address) => !address.includes('undefined'));

/** Every answer that these nights have results for. */
function allAnswers(nights: readonly Night[], sources = SOURCES): Answer[] {
  const views = allAddresses.flatMap((address) => {
    try {
      return [answer(nights, address, sources)];
    } catch (error) {
      assert.match(String(error), /There are no results/);
      return [];
    }
  });
  return [answer(nights, '/', sources), answer(nights, '/orm/under-load', sources), ...views];
}

const dateIn = (text: string) =>
  new Date(text).toLocaleDateString('en-GB', {
    ...{ day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' },
  });
const DIRECTIONS = /faster|slower|less CPU time|more CPU time|more throughput|less throughput/;

/** What of the data doesn't stand in the text. */
function missingIn(text: string, value: unknown, path = ''): string[] {
  const field = path.split('.').at(-1) ?? '';
  if (value === null || typeof value === 'boolean' || field === 'form' || field === 'kind')
    return [];
  if (typeof value === 'number') {
    const shown = value.toLocaleString('en', { maximumFractionDigits: 3 });
    const isThere = new RegExp(`(?<![\\d.,])${shown.replaceAll('.', '\\.')}(?![\\d]|[.,]\\d)`);
    const asPercent = field === 'shareOfMaximum' ? `${value * 100}%` : undefined;
    return isThere.test(text) || (asPercent && text.includes(asPercent))
      ? []
      : [`${path}: ${shown}`];
  }
  if (typeof value === 'object') {
    return Object.entries(value).flatMap(([name, each]) =>
      missingIn(text, each, `${path}.${name}`),
    );
  }
  const words = String(value);
  if (field === 'direction') return DIRECTIONS.test(text) ? [] : [`${path}: ${words}`];
  const place = words.split('#/measurements/')[1];
  const ways = [words, WORDS[words], ...(place ? [place] : [])];
  if (/^\d{4}-\d\d-\d\d$/.test(words)) ways.push(dateIn(words));
  // Some begin a line, with a capital.
  const inText = (each: string | undefined) =>
    each !== undefined && text.toLowerCase().includes(each.toLowerCase());
  return ways.some(inText) ? [] : [`${path}: ${words}`];
}

for (const [name, nights] of [
  ['one real night', [nightOf(1, [], { sqlTexts })]],
  ['ten made nights', NIGHTS],
  [
    "a night with the wait for PostgreSQL's log",
    [nightOf(1, [withMinWalWriteMs(1)], { sqlTexts })],
  ],
] as const) {
  test(`${name}: all that the data hold stands in the text, and nothing by others in either`, () => {
    const answers = allAnswers(nights);
    assert.ok(answers.length >= 12, `only ${answers.length} answers`);
    for (const each of answers) {
      const text = markdownOf(each);
      assert.deepEqual(missingIn(text, each), [], each.address);
      for (const shown of [text, JSON.stringify(each)]) {
        assert.doesNotMatch(shown, /PLANTED|undefined|NaN|Infinity/, each.address);
      }
    }
  });
}

test('the check above finds a figure or a text that is missing', () => {
  const made = viewOf(NIGHTS, CHECKOUT);
  const text = markdownOf(made);
  assert.notDeepEqual(missingIn(text.replaceAll('7.11.0', ''), made), []);
  const [first] = made.figures;
  assert.ok(first?.cpuMs);
  assert.notDeepEqual(missingIn(text.replaceAll(String(first.cpuMs.median), ''), made), []);
});

test('the real night gives the figures of the checkout, and too few nights for a verdict', () => {
  const { figures, comparisons, queries, calculated } = viewOf([nightOf(1)], CHECKOUT);
  const shown = figures.map(({ tool, way, responseTimeMs, averageQueries }) =>
    [tool.version, way.name, responseTimeMs?.median, averageQueries].join(' '),
  );
  assert.deepEqual(shown, [
    '8.0.1 main way 18.5 12',
    '8.0.1 fewer calls 13.6 8',
    '7.10.1 main way 18.1 13',
    '7.10.1 fewer calls 14.9 10',
    '8.23.1 main way 3.9 2',
    '8.1.0-dev.51 main way 17.1 12',
    '8.1.0-dev.51 fewer calls 12.7 8',
  ]);
  assert.ok(comparisons.length > 0);
  assert.ok(
    comparisons.every(({ result, ratio }) => result === 'too few nights' && ratio === null),
  );
  assert.equal(queries[0]?.bySize.length, 5);
  assert.deepEqual(
    calculated.map(({ responseTimeMs }) => responseTimeMs),
    [67, 70, 12],
  );
});

test('an unreleased build has figures with its date and commit, and no comparison', () => {
  for (const each of allAnswers(NIGHTS)) {
    const parts =
      each.kind === 'view' ? [each] : each.kind === 'under load' ? each.loads : each.requests;
    for (const { comparisons } of parts) {
      assert.ok(comparisons.every((one) => one.of.released && one.with.released));
    }
  }
  const { figures, withoutComparison } = viewOf([nightOf(1)], CHECKOUT);
  const dev = figures.find(({ tool }) => !tool.released)?.tool;
  assert.deepEqual([dev?.builtOn, dev?.commit], ['2026-12-31', DEV_COMMIT]);
  assert.ok(withoutComparison.some(({ tool }) => tool?.version === '8.1.0-dev.51'));
});

test('failed nights are named, and the medians of the common nights where they differ', () => {
  const whole = viewOf(NIGHTS.slice(0, 7), MAXIMUM);
  const [first] = whole.figures;
  assert.deepEqual(first?.nights.withoutFigure, [
    { reason: 'the tool failed', nights: 2, countsAs: 'worst' },
  ]);
  assert.match(markdownOf(whole), /7 of 7; failed on 2 of 7 nights/);

  const times = [10, 10, 10, 10, 30, 30, 30, 30];
  const nights = times.map((ms, i) =>
    nightOf(i + 1, [
      checkoutOf('Prisma 8', ms),
      checkoutOf('Prisma 7', i === 6 ? 'the test failed' : 16),
    ]),
  );
  const [compared] = viewOf(nights, CHECKOUT).comparisons;
  assert.equal(compared?.medians.of, 10);
  assert.equal(compared.ownMedians?.of, 30.1);
  assert.match(
    markdownOf(viewOf(nights, CHECKOUT)),
    /10 and 15.9 ms \(from its own nights, each has 30.1 and 15.9 ms\)|10 and 16 ms \(from its own nights, each has 30 and 16 ms\)/,
  );
});

test('after a release, the last verdict stands with its versions, its night and its address', () => {
  const nights = Array.from({ length: 9 }, (_, i) =>
    nightOf(i + 1, [
      ...[checkoutOf('Prisma 8', 20), checkoutOf('Prisma 7', 16)],
      ...(i > 6 ? [releaseOf('Prisma 8', '8.1.0')] : []),
    ]),
  );
  const [compared] = viewOf(nights, CHECKOUT).comparisons;
  assert.equal(compared?.result, 'too few nights');
  assert.deepEqual(compared.nights, { valid: 2, needed: 7 });
  assert.deepEqual(compared.lastVerdict, {
    ...{ result: 'clear difference', direction: 'worse', ratio: compared.lastVerdict?.ratio },
    ...{ versions: ['8.0.1', '7.10.1'], night: dayOf(7) },
    address: '/orm/checkout/postgresql/2027-01-07/node/alone',
  });
});

test('a tool that failed on four nights has no number, in the answer, its sentence and its comparison', () => {
  const nights = Array.from({ length: 7 }, (_, i) =>
    nightOf(i + 1, [maximumOf('Prisma 8', i < 4 ? 'the tool failed' : 1200)]),
  );
  const whole = viewOf(nights, MAXIMUM);
  const [first] = whole.figures;
  assert.equal(first?.state, 'fails at this load');
  assert.equal(first.requestsPerSecond, undefined);
  assert.equal(whole.comparisons[0]?.result, 'no figure');
  assert.equal(whole.comparisons[0].ratio, null);
  assert.match(markdownOf(whole), /no figure: Prisma 8: fails at this load, on 4 of 7 nights/);
});

test('a comparison of maxima says which way it errs', () => {
  const errsWith = (ofPrisma8: 'app' | 'database', ofPrisma7: 'app' | 'database') =>
    viewOf(
      [nightOf(1, [limitedBy('Prisma 8', ofPrisma8), limitedBy('Prisma 7', ofPrisma7)])],
      MAXIMUM,
    ).comparisons[0]?.errs;
  assert.equal(errsWith('app', 'app'), undefined);
  assert.equal(errsWith('app', 'database'), 'for Prisma 8');
  assert.equal(errsWith('database', 'app'), 'for Prisma 7');
  assert.equal(errsWith('database', 'database'), 'either way');
});

test('at 80% of its maximum, a tool has a median and the nights that it held, and no comparison', () => {
  const { figures, comparisons } = viewOf([nightOf(1)], AT_80);
  assert.deepEqual(comparisons, []);
  // In the real night, answers of Prisma 8 were delayed for 34 seconds here.
  assert.deepEqual(
    figures.map(({ nights }) => nights.held),
    [0, 1, 1, 0],
  );
  assert.ok(figures.every(({ responseTimeMs }) => responseTimeMs?.p95 === undefined));
});

test('the highest memory is shown only for the maximum 1 ms from the database', () => {
  const { maximum } = answer([nightOf(1)], '/') as FrontPage;
  assert.deepEqual(
    [...new Set(maximum.filter((each) => each.highestMemoryMb).map((each) => each.roundTripMs))],
    [1],
  );
  const { loads } = answer([nightOf(1)], '/orm/under-load') as UnderLoad;
  for (const { view, figures } of loads) {
    const isMaximum = view === 'traffic-maximum';
    assert.ok(
      figures.every((each) => (each.highestMemoryMb !== undefined) === isMaximum),
      view,
    );
  }
});

test('beside the whole traffic with prepared queries stands the request that it leaves out', () => {
  const { keptInMainWay } = viewOf([nightOf(1)], MAXIMUM);
  assert.deepEqual(
    keptInMainWay?.map(({ task, comparison }) => [task, comparison.ofWay, comparison.withWay]),
    [['next order to pack', 'prepared statements', 'main way']],
  );
  const front = answer([nightOf(1)], '/') as FrontPage;
  assert.equal(front.keptInMainWay?.length, 1);
  assert.doesNotMatch(markdownOf(front), /makes it slower/);
});

test('a cause is confirmed only once its SQL has been read, and no longer when the SQL changes', () => {
  const [unread] = viewOf([nightOf(1)], CHECKOUT).causes;
  assert.ok(unread);
  assert.deepEqual([unread.confirmed, unread.because], [false, 'its SQL has not been read yet']);
  const sql = new Map(unread.judgedQueries.map((id) => [id, `select '${id}'`]));
  assert.equal(viewOf([nightOf(1)], CHECKOUT, { ...SOURCES, sql }).causes[0]?.confirmed, true);

  const changed = nightOf(1, [
    (each) => {
      const queries = each.figures?.queries;
      if (!queries || each.tool.name !== 'Prisma 8') return undefined;
      const statements = queries.statements.map((one) => ({ ...one, id: '0123456789ab' }));
      return { ...each, figures: { queries: { ...queries, statements } } };
    },
  ]);
  const [cause] = viewOf([changed], CHECKOUT, { ...SOURCES, sql }).causes;
  assert.deepEqual(
    [cause?.confirmed, cause?.because],
    [false, 'the SQL that Prisma sends has changed since'],
  );
  assert.ok(cause?.notSentAnyMore?.length);

  // If Prisma stops sending a query, the cause may be gone, too.
  const fewer = nightOf(1, [
    (each) => {
      const queries = each.figures?.queries;
      if (!queries || each.tool.name === 'pg') return undefined;
      const statements = queries.statements.slice(0, 1);
      return { ...each, figures: { queries: { ...queries, statements } } };
    },
  ]);
  assert.equal(viewOf([fewer], CHECKOUT, { ...SOURCES, sql }).causes[0]?.confirmed, false);
});

test('an answer that shows one version of Prisma judges its cause by the SQL of both', () => {
  const made = viewOf([nightOf(1)], CHECKOUT.replace('alone', 'way-fewer-calls'));
  assert.deepEqual(made.causes, viewOf([nightOf(1)], CHECKOUT).causes);
  assert.equal(made.causes[0]?.notSentAnyMore, undefined);
});

test('a false id in a file does not show SQL that somebody has read', () => {
  const shownIn = (night: Night) =>
    viewOf([night], CHECKOUT).queries.flatMap(({ bySize }) =>
      bySize.flatMap(({ statements }) => statements),
    );
  const [id = ''] = shownIn(nightOf(1));
  const { sqlTexts: texts = {} } = nightOf(1).run;
  const other = Object.entries(texts).find(([each]) => each !== id)?.[1] ?? foreignText('');
  const swapped = nightOf(1, [], { sqlTexts: { ...texts, [id]: other } });
  assert.ok(texts[id]);
  assert.ok(!shownIn(swapped).includes(id));
});

test("where a figure holds the wait for PostgreSQL's log, the text says so, and only there", () => {
  const textOf = (address: string, ...changes: Change[]) =>
    markdownOf(answer([nightOf(1, changes)], address, SOURCES));
  const alone = textOf(CHECKOUT, withMinWalWriteMs(1));
  assert.match(
    alone,
    /\*\*Conditions:.*A commit in PostgreSQL waits.* each such write take at least 1 ms, as on a network disk/,
  );
  assert.match(alone, /"Not explained" includes about 1 ms in which the commit waits/);
  assert.match(alone, /About the maximum: A commit in PostgreSQL waits until/);
  const most = CHECKOUT.replace(/alone$/, 'alone-maximum');
  assert.match(
    textOf(most, withMinWalWriteMs(1)),
    /With a slower disk, this maximum would be lower/,
  );
  const whole = textOf(MAXIMUM, withMinWalWriteMs(1));
  assert.match(whole, /each such write take at least 1 ms, as on a network disk/);
  assert.doesNotMatch(whole, /With a slower disk|"Not explained" includes/);
  // Results from before we added the delay don't name a length.
  for (const address of [CHECKOUT, most]) assert.doesNotMatch(textOf(address), /write-ahead log/);
});

test('at another load for each tool, the first sentence says so, with each load', () => {
  const made = viewOf([nightOf(1)], CHECKOUT.replace('alone', 'traffic-80-percent'));
  const text = markdownOf(made);
  assert.match(text, /\*\*Each tool had another load, so these times are not for comparing tools/);
  assert.match(
    text,
    /474.4 ms at 943 requests per second of the whole traffic, held on 0 of 1 night/,
  );
});

test('the sentence on two maxima says which way the ratio errs', () => {
  const sentenceWith = (
    ofPrisma8: number,
    limits: readonly ['app' | 'database', 'app' | 'database'],
  ) => {
    const nights = Array.from({ length: 7 }, (_, i) =>
      nightOf(i + 1, [
        ...[maximumOf('Prisma 8', ofPrisma8), maximumOf('Prisma 7', 1300)],
        ...[limitedBy('Prisma 8', limits[0]), limitedBy('Prisma 7', limits[1])],
      ]),
    );
    return (
      markdownOf(viewOf(nights, MAXIMUM))
        .split('\n')
        .find((line) => line.startsWith('**The most')) ?? ''
    );
  };
  const better = sentenceWith(1700, ['app', 'database']);
  assert.match(
    better,
    /Prisma 8.0.1 clearly answers more: 1.31 times as many requests per second as Prisma 7.10.1/,
  );
  assert.match(better, /This ratio flatters Prisma 8/);
  assert.match(sentenceWith(1700, ['database', 'app']), /The real ratio may be larger/);
  assert.match(sentenceWith(1000, ['database', 'app']), /This ratio flatters Prisma 7/);
  assert.doesNotMatch(sentenceWith(1700, ['app', 'app']), /ratio/);
});

test('the other runtime, and every other view that an answer names, has an address that is known', () => {
  const nights = Array.from({ length: 9 }, (_, i) =>
    nightOf(i + 1, i > 6 ? [releaseOf('Prisma 8', '8.1.0')] : []),
  );
  const addressesIn = (value: unknown): string[] =>
    typeof value !== 'object' || value === null
      ? []
      : Object.entries(value).flatMap(([name, each]) =>
          name === 'address' && typeof each === 'string' ? [each] : addressesIn(each),
        );
  const ofWay = viewOf(nights, CHECKOUT.replace('alone', 'way-fewer-calls'));
  assert.ok(ofWay.maximum?.comparisons.some(({ lastVerdict }) => lastVerdict));
  const all = allAnswers(nights).filter(({ kind }) => kind !== 'front page');
  const addresses = new Set(all.flatMap(addressesIn));
  assert.ok(addresses.size > 5);
  for (const each of addresses) assert.doesNotThrow(() => addressFrom(each), each);

  const onBun = nightOf(1);
  const both = {
    ...onBun,
    run: {
      ...onBun.run,
      measurements: onBun.run.measurements.flatMap((each) => [
        each,
        { ...each, conditions: { ...each.conditions, runtime: 'Bun 1.5.0' } },
      ]),
    },
  };
  const [first] = viewOf([both], CHECKOUT).atOtherConditions;
  assert.deepEqual(
    [first?.what, first?.address, first?.figures.length],
    ['the same on Bun', '/orm/checkout/postgresql/2027-01-01/bun/alone', 3],
  );
});

test('an answer whose newest nights gave no figures says so, and from which nights they are', () => {
  const nights = Array.from({ length: 10 }, (_, i) =>
    nightOf(
      i + 1,
      i < 7
        ? []
        : (['Prisma 8', 'Prisma 7', 'pg'] as const).map((name) =>
            checkoutOf(name, 'the test failed'),
          ),
    ),
  );
  const made = viewOf(nights, CHECKOUT);
  assert.equal(made.figures[0]?.nights.newest, dayOf(7));
  assert.ok(made.notices.some(({ kind }) => kind === 'older figures'));
  assert.equal(
    viewOf(nights.slice(0, 7), CHECKOUT).notices.some(({ kind }) => kind === 'older figures'),
    false,
  );
});

test('a 95th percentile from fewer nights than the median says from how many', () => {
  const few: Change = (each) =>
    each.figures?.responseTimes && each.tool.name === 'Prisma 8' && each.task.name === 'checkout'
      ? {
          ...each,
          figures: {
            ...each.figures,
            responseTimes: countsOf(Array.from({ length: 50 }, () => 20_000)),
          },
        }
      : undefined;
  const made = viewOf([nightOf(1), nightOf(2, [few])], CHECKOUT);
  assert.equal(made.figures[0]?.responseTimeMs?.p95?.nights, 1);
  assert.match(markdownOf(made), /, from 1 night \|/);
});

test('SQL is shown once all of it has been read, as the copy of the repository', () => {
  const answerWith = (sql: Sources['sql']) => viewOf([nightOf(1)], CHECKOUT, { ...SOURCES, sql });
  const ids = answerWith(new Map())
    .queries.filter(({ tool }) => tool.released)
    .flatMap(({ bySize }) => bySize.flatMap(({ statements }) => statements));
  const all = new Map(ids.map((id) => [id, `select 'read ${id}'`]));
  const shown = answerWith(all);
  assert.equal(shown.sql?.shown, true);
  assert.deepEqual(missingIn(markdownOf(shown), shown), []);
  all.delete(ids[0] ?? '');
  assert.deepEqual([answerWith(all).sql?.shown, answerWith(all).sql?.texts], [false, undefined]);
});

test('the code is that of the released tools, or the answer says why there is none', () => {
  const { code } = viewOf([nightOf(1)], CHECKOUT);
  assert.deepEqual(
    code.map(({ tool, way, text }) => [tool.version, way.name, text?.split('\n')[0]]),
    [
      ['8.0.1', 'main way', "const SQL = 'select 1';"],
      ['8.0.1', 'fewer calls', 'checkout: (id) => db.fewer(id)'],
      ['7.10.1', 'main way', "const SQL = 'select 1';"],
      ['7.10.1', 'fewer calls', 'checkout: (id) => db.fewer(id)'],
      ['8.23.1', 'main way', "const SQL = 'select 1';"],
    ],
  );
  const foreign = viewOf([nightOf(1)], CHECKOUT, { ...SOURCES, fileAt: () => undefined });
  assert.ok(foreign.code.every(({ text, missing }) => text === undefined && missing));
  assert.match(markdownOf(foreign), /not shown, because its commit is not in the history/);
});

test('if the code changed within the nights, the newest is shown, and the answer says so', () => {
  const nights = [
    nightOf(1, [], { benchmarkCommit: '1'.repeat(40) }),
    nightOf(2, [], { benchmarkCommit: '2'.repeat(40) }),
  ];
  const fileAt = (commit: string) =>
    commit.startsWith('2') ? CODE.replace('select 1', 'select 2') : CODE;
  const made = viewOf(nights, CHECKOUT, { ...SOURCES, fileAt });
  const [main, fewer] = made.code;
  assert.match(main?.text ?? '', /select 2/);
  assert.deepEqual(
    [main?.changedWithinTheseNights, fewer?.changedWithinTheseNights],
    [true, undefined],
  );
  assert.match(markdownOf(made), /This code changed within these nights/);
});

test('an answer for an earlier night ignores the later ones, and names missing nights', () => {
  const early = viewOf(NIGHTS, CHECKOUT.replace('newest', dayOf(3)));
  assert.equal(early.nights.count, 3);
  assert.deepEqual(early, viewOf(NIGHTS.slice(0, 3), CHECKOUT.replace('newest', dayOf(3))));
  const missing = viewOf(NIGHTS, CHECKOUT).notices.find(({ kind }) => kind === 'nights missing');
  assert.deepEqual(missing?.nights, [dayOf(4)]);
  assert.throws(
    () => answer(NIGHTS, CHECKOUT.replace('newest', dayOf(4))),
    /no results of a night/,
  );
});

test('a task that nobody has looked into says so', () => {
  const text = markdownOf(
    answer([nightOf(1)], '/orm/under-load/postgresql/newest/node/traffic-400'),
  );
  assert.doesNotMatch(text, /Why the tools differ/);
  const pages = viewOf([nightOf(1)], CHECKOUT.replace('checkout', 'next-order-to-pack'));
  assert.equal(pages.causes.length, 1);
  const unknown = { ...pages, causes: [], whatToWrite: null };
  assert.match(markdownOf(unknown), /The cause isn't known yet/);
});
