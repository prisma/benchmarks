import type { Answers } from '../check.ts';
import { main, requireNode, requireOnlyRun } from '../tools.ts';
import { answersOf, CHECKED, problemsOf, requireNoneUnexpected } from './answers.ts';
import { prepareClients, startShop } from './clients.ts';
import { prepareDatabase } from './database.ts';
import { differencesOf } from './descriptions.ts';
import { queriesOf } from './queries.ts';
import { tableOf } from './tables.ts';

await main(async () => {
  requireNode();
  await requireOnlyRun();
  const names = process.argv.slice(2);
  const clients = await prepareClients(names.length > 0 ? names : ['latest']);
  const withFreshDatabase = await prepareDatabase(CHECKED);

  for (const folder of new Set(clients.flatMap(({ tool }) => tool.folder ?? []))) {
    const found = await withFreshDatabase(({ url }) => differencesOf(folder, url));
    if (found.length > 0) {
      throw new Error(
        `The database that shop/schema.sql makes differs from what Prisma is told:\n  ${found.join('\n  ')}`,
      );
    }
  }
  console.log('shop/schema.sql and the descriptions for Prisma 7 and Prisma 8 say the same.');

  let expected: Answers | undefined;
  const queries = new Map<string, Record<string, number>>();
  let failed = 0;
  for (const client of clients) {
    let failure: Error | undefined;
    const problems = await withFreshDatabase(async (fresh) => {
      const shop = await startShop(client, fresh.url);
      try {
        const answers = await answersOf(shop, fresh);
        expected ??= requireNoneUnexpected(answers);
        queries.set(client.name, await queriesOf(shop, fresh));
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
  const columns = [...queries];
  const rows = Object.keys(columns[0]?.[1] ?? {}).map((request) => [
    request,
    ...columns.map(([, counts]) => String(counts[request])),
  ]);
  console.log(
    tableOf(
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
