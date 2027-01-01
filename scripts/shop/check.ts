import type { Answers } from '../check.ts';
import { main, requireNode, requireOnlyRun } from '../tools.ts';
import { answersOf, CHECK_SIZE, problemsOf, requireNoneUnexpected } from './answers.ts';
import { prepareClients, startShop } from './clients.ts';
import { prepareDatabase } from './database.ts';
import { schemaDifferencesOf } from './descriptions.ts';
import { statementCountsOf } from './statements.ts';
import { markdownTable } from './tables.ts';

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
  const statements = new Map<string, Record<string, number>>();
  let failed = 0;
  for (const client of clients) {
    let failure: Error | undefined;
    const problems = await withFreshDatabase(async (fresh) => {
      const shop = await startShop(client, fresh.url);
      try {
        const answers = await answersOf(shop, fresh);
        expected ??= requireNoneUnexpected(answers);
        statements.set(client.name, await statementCountsOf(shop, fresh));
        return problemsOf(expected, answers).map(({ details }) => details);
      } finally {
        shop.stop();
      }
    }).catch((error: Error) => {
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
  // Node and Bun share a column if a tool sends the same number of statements on both.
  const columns = [
    ...Map.groupBy(statements, ([name, counts]) =>
      JSON.stringify([name.replace(/ on .*/, ''), counts]),
    ).values(),
  ].map((same): [string, Record<string, number>] => {
    const [[name, counts] = ['', {}]] = same;
    return [same.length > 1 ? name.replace(/ on .*/, '') : name, counts];
  });
  const rows = Object.keys(columns[0]?.[1] ?? {}).map((request) => [
    request,
    ...columns.map(([, counts]) => String(counts[request])),
  ]);
  console.log(
    markdownTable(
      '\nStatements for each request, with BEGIN, COMMIT and the one that looks up the session',
      columns.map(([name]) => name),
      rows,
    ),
  );
  if (failed > 0) {
    throw new Error(
      `${failed} of ${clients.length} failed, or answered differently from ${clients[0]?.name}. The details are above.`,
    );
  }
  console.log(`All gave the same ${Object.keys(expected ?? {}).length} answers.`);
});
