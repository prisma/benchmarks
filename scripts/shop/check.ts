import type { Answers } from '../check.ts';
import { main, requireNode, requireOnlyRun } from '../tools.ts';
import {
  answersOf,
  CHECK_SIZE,
  inOtherWaysText,
  problemsOf,
  requireNoneUnexpected,
  serverInOtherWays,
  slowAnswersOf,
  slowProblemsOf,
} from './answers.ts';
import { type Client, prepareClients, type ShopServer, startShop } from './clients.ts';
import { type FreshDatabase, prepareDatabase } from './database.ts';
import { schemaDifferencesOf } from './descriptions.ts';
import { caseNameOf, countQueries, prepareToCount } from './queries.ts';
import { startQueryLog } from './query-log.ts';
import { plainTextOf } from './results.ts';
import { singleAnswersOf, startCaller } from './single-calls.ts';
import { clientTable, numberAndChain } from './tables.ts';

await main(async () => {
  requireNode();
  await requireOnlyRun();
  const names = process.argv.slice(2);
  const clients = await prepareClients(names.length > 0 ? names : ['latest']);
  const withFreshDatabase = await prepareDatabase(CHECK_SIZE);

  for (const folder of new Set(clients.flatMap(({ tool }) => tool.buildFolder ?? []))) {
    const found = await withFreshDatabase(({ url }) => schemaDifferencesOf(folder, url));
    if (found.length > 0) {
      throw new Error(
        `shop/schema.sql and the Prisma schemas don't describe the same tables. Change what is wrong:\n  ${found.join('\n  ')}`,
      );
    }
  }
  console.log('The schemas for Prisma 7 and Prisma 8 match shop/schema.sql.');

  let expected: Answers | undefined;
  let expectedOfSlow: Answers | undefined;
  let expectedOfCalls: Answers | undefined;
  const columns: Parameters<typeof clientTable>[1][number][] = [];
  let failed = 0;
  const problemsInOtherWays = (client: Client) =>
    withFreshDatabase(async (fresh) => {
      const shop = await startShop(client, fresh.url);
      try {
        const other = serverInOtherWays(shop);
        if (other === undefined) return [];
        return problemsOf(expected ?? {}, await answersOf(other, fresh)).map(
          ({ details }) => `${inOtherWaysText(client)} ${details}`,
        );
      } finally {
        shop.stop();
      }
    });
  /** In shops of their own, because both these questions and the others store rows. */
  const problemsInSlowQueries = async (client: Client) => {
    const ask = <T>(use: (shop: ShopServer, fresh: FreshDatabase) => Promise<T>) =>
      withFreshDatabase(async (fresh) => {
        const shop = await startShop(client, fresh.url);
        try {
          return await use(shop, fresh);
        } finally {
          shop.stop();
        }
      });
    expectedOfSlow ??= requireNoneUnexpected(
      await ask((shop, fresh) => slowAnswersOf(shop, fresh, 'rightAnswer')),
    );
    const right = expectedOfSlow;
    const found = await ask((shop, fresh) => slowProblemsOf(shop, fresh, right));
    return found.map(({ details }) => details);
  };
  /** The calls without a web server. */
  const problemsInSingleCalls = async (client: Client) => {
    if (client.singleCalls === undefined) return [];
    const answers = await withFreshDatabase(async (fresh) => {
      const caller = startCaller(client, fresh.url, fresh.size);
      return singleAnswersOf(caller, fresh).finally(caller.stop);
    });
    expectedOfCalls ??= requireNoneUnexpected(answers);
    return problemsOf(expectedOfCalls, answers).map(({ details }) => details);
  };
  for (const client of clients) {
    let failure: Error | undefined;
    const problems = await withFreshDatabase(async (fresh) => {
      await prepareToCount(fresh);
      const log = await startQueryLog(fresh.url);
      const shop = await startShop(client, log.through(fresh.url));
      try {
        const answers = await answersOf(shop, fresh);
        expected ??= requireNoneUnexpected(answers);
        const cases = await countQueries(shop, log, fresh);
        for (const each of cases) {
          const { missing, counted } = each;
          const why = missing
            ? plainTextOf(missing.details)
            : counted && 'details' in counted.records
              ? counted.records.details
              : undefined;
          // Not whether it is empty: some errors have no message.
          if (why !== undefined) {
            throw new Error(
              `The queries of "${caseNameOf(each)}", or the records that they returned, could not be counted: ${why}`,
            );
          }
        }
        columns.push({
          name: client.name.replace(/ on (\w+) .*/, ', $1'),
          cells: Object.fromEntries(
            cases.flatMap(({ counted, ...each }) =>
              counted
                ? [
                    [
                      caseNameOf(each),
                      numberAndChain(counted.statements.length, counted.longestChain),
                    ],
                  ]
                : [],
            ),
          ),
        });
        return problemsOf(expected, answers).map(({ details }) => details);
      } finally {
        shop.stop();
        log.close();
      }
    })
      .then(async (found) => [
        ...found,
        ...(await problemsInSlowQueries(client)),
        ...(await problemsInOtherWays(client)),
        ...(await problemsInSingleCalls(client)),
      ])
      .catch((error: Error) => {
        failure = error;
        return [error.message];
      });
    // Without the first client's answers, there is nothing to compare the others with.
    if (expected === undefined) throw new Error(`${client.name} failed: ${problems.join('\n')}`);
    const result = failure
      ? 'FAILED       '
      : problems.length > 0
        ? 'WRONG ANSWERS'
        : 'same answers ';
    console.log(
      client === clients[0] ? `Comparing with ${client.name}` : `${result} ${client.name}`,
    );
    for (const problem of problems) console.log(`  ${problem}`);
    if (problems.length > 0) failed++;
  }
  console.log(
    clientTable(
      '\nQueries of each request: their number, and how many of them stand in the longest chain in which each waits for the one before. BEGIN, COMMIT and the one that looks up the session count, too',
      columns,
    ),
  );
  if (failed > 0) {
    throw new Error(
      `${failed} of ${clients.length} failed, or answered differently from ${clients[0]?.name}. The details are above.`,
    );
  }
  console.log(`All gave the same ${Object.keys(expected ?? {}).length} answers.`);
});
